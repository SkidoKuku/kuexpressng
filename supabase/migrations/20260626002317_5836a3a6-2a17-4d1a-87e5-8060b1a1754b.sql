
-- =========================================================================
-- 1) Extend wallet category enum to include marketplace purchases
-- =========================================================================
ALTER TYPE public.tx_category ADD VALUE IF NOT EXISTS 'marketplace';

-- =========================================================================
-- 2) Categories
-- =========================================================================
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  emoji text NOT NULL DEFAULT '🛍️',
  color text NOT NULL DEFAULT 'from-primary to-primary',
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.categories TO anon, authenticated;
GRANT ALL ON public.categories TO service_role;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Categories are public" ON public.categories FOR SELECT USING (true);

-- =========================================================================
-- 3) Vendors
-- =========================================================================
CREATE TABLE public.vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  rating numeric(2,1) NOT NULL DEFAULT 0,
  emoji text NOT NULL DEFAULT '🏪',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.vendors TO anon, authenticated;
GRANT INSERT, UPDATE ON public.vendors TO authenticated;
GRANT ALL ON public.vendors TO service_role;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Active vendors are public" ON public.vendors FOR SELECT USING (is_active = true);
CREATE POLICY "Owners can update own vendor" ON public.vendors FOR UPDATE TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Authenticated can create vendor" ON public.vendors FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());
CREATE TRIGGER vendors_updated_at BEFORE UPDATE ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================================
-- 4) Products
-- =========================================================================
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  category_slug text NOT NULL REFERENCES public.categories(slug) ON UPDATE CASCADE,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  price_kobo bigint NOT NULL CHECK (price_kobo >= 0),
  old_price_kobo bigint CHECK (old_price_kobo IS NULL OR old_price_kobo >= price_kobo),
  emoji text NOT NULL DEFAULT '📦',
  rating numeric(2,1) NOT NULL DEFAULT 0,
  sold int NOT NULL DEFAULT 0,
  stock int NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_category_idx ON public.products(category_slug);
CREATE INDEX products_vendor_idx ON public.products(vendor_id);
GRANT SELECT ON public.products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Active products are public" ON public.products FOR SELECT USING (is_active = true);
CREATE POLICY "Vendor owners manage products" ON public.products FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.owner_id = auth.uid()));
CREATE TRIGGER products_updated_at BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================================
-- 5) Cart
-- =========================================================================
CREATE TABLE public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  qty int NOT NULL DEFAULT 1 CHECK (qty > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);
CREATE INDEX cart_items_user_idx ON public.cart_items(user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cart_items TO authenticated;
GRANT ALL ON public.cart_items TO service_role;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own cart" ON public.cart_items FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE TRIGGER cart_items_updated_at BEFORE UPDATE ON public.cart_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================================
-- 6) Orders & order items
-- =========================================================================
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_code text NOT NULL UNIQUE DEFAULT ('KX-' || to_char(now(), 'YYMMDD') || upper(substring(replace(gen_random_uuid()::text,'-',''),1,5))),
  subtotal_kobo bigint NOT NULL,
  shipping_kobo bigint NOT NULL DEFAULT 0,
  total_kobo bigint NOT NULL,
  status text NOT NULL DEFAULT 'processing',
  payment_method text NOT NULL DEFAULT 'wallet',
  delivery_name text NOT NULL,
  delivery_phone text NOT NULL,
  delivery_address text NOT NULL,
  delivery_city text NOT NULL,
  delivery_state text NOT NULL,
  notes text,
  wallet_tx_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_user_idx ON public.orders(user_id, created_at DESC);
GRANT SELECT ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own orders" ON public.orders FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE TRIGGER orders_updated_at BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  name text NOT NULL,
  emoji text NOT NULL DEFAULT '📦',
  unit_price_kobo bigint NOT NULL,
  qty int NOT NULL,
  line_total_kobo bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_items_order_idx ON public.order_items(order_id);
GRANT SELECT ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own order items" ON public.order_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid()));

-- =========================================================================
-- 7) place_order_from_cart — atomic: debit wallet + create order + clear cart
-- =========================================================================
CREATE OR REPLACE FUNCTION public.place_order_from_cart(
  _user_id uuid,
  _delivery_name text,
  _delivery_phone text,
  _delivery_address text,
  _delivery_city text,
  _delivery_state text,
  _notes text DEFAULT NULL,
  _payment_method text DEFAULT 'wallet'
) RETURNS public.orders
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  subtotal bigint := 0;
  shipping bigint := 0;
  total bigint := 0;
  o public.orders;
  tx public.wallet_transactions;
  r RECORD;
BEGIN
  -- Lock & compute subtotal from current cart
  SELECT COALESCE(SUM(p.price_kobo * c.qty), 0) INTO subtotal
  FROM public.cart_items c
  JOIN public.products p ON p.id = c.product_id AND p.is_active = true
  WHERE c.user_id = _user_id;

  IF subtotal = 0 THEN RAISE EXCEPTION 'Cart is empty'; END IF;

  shipping := CASE WHEN subtotal >= 2500000 THEN 0 ELSE 150000 END;
  total := subtotal + shipping;

  -- Create order shell first so order_items can reference it
  INSERT INTO public.orders (
    user_id, subtotal_kobo, shipping_kobo, total_kobo, payment_method,
    delivery_name, delivery_phone, delivery_address, delivery_city, delivery_state, notes
  ) VALUES (
    _user_id, subtotal, shipping, total, _payment_method,
    _delivery_name, _delivery_phone, _delivery_address, _delivery_city, _delivery_state, _notes
  ) RETURNING * INTO o;

  -- Snapshot items
  FOR r IN
    SELECT p.id AS product_id, p.vendor_id, p.name, p.emoji, p.price_kobo, c.qty
    FROM public.cart_items c
    JOIN public.products p ON p.id = c.product_id AND p.is_active = true
    WHERE c.user_id = _user_id
  LOOP
    INSERT INTO public.order_items (order_id, product_id, vendor_id, name, emoji, unit_price_kobo, qty, line_total_kobo)
    VALUES (o.id, r.product_id, r.vendor_id, r.name, r.emoji, r.price_kobo, r.qty, r.price_kobo * r.qty);
    UPDATE public.products SET sold = sold + r.qty WHERE id = r.product_id;
  END LOOP;

  -- Debit wallet (only wallet method supported here for now)
  IF _payment_method = 'wallet' THEN
    SELECT * INTO tx FROM public.wallet_transact(
      _user_id, 'debit'::tx_type, 'marketplace'::tx_category,
      total, 'Order ' || o.order_code,
      'Marketplace purchase',
      jsonb_build_object('order_id', o.id, 'order_code', o.order_code)
    );
    UPDATE public.orders SET wallet_tx_id = tx.id WHERE id = o.id RETURNING * INTO o;
  ELSE
    RAISE EXCEPTION 'Payment method % not yet supported', _payment_method;
  END IF;

  -- Clear cart
  DELETE FROM public.cart_items WHERE user_id = _user_id;

  RETURN o;
END $$;

REVOKE ALL ON FUNCTION public.place_order_from_cart(uuid,text,text,text,text,text,text,text) FROM public;
GRANT EXECUTE ON FUNCTION public.place_order_from_cart(uuid,text,text,text,text,text,text,text) TO service_role;

-- =========================================================================
-- 8) Seed catalog (categories, default vendor, products)
-- =========================================================================
INSERT INTO public.categories (slug, name, emoji, color, sort_order) VALUES
  ('fashion','Fashion','👗','from-pink-400 to-rose-500',1),
  ('phones','Phones','📱','from-sky-400 to-blue-600',2),
  ('watches','Watches','⌚','from-amber-400 to-orange-500',3),
  ('jewellery','Jewellery','💎','from-fuchsia-400 to-purple-600',4),
  ('beauty','Beauty','💄','from-rose-400 to-red-500',5),
  ('groceries','Groceries','🛒','from-lime-400 to-green-600',6),
  ('electronics','Electronics','🔌','from-slate-400 to-slate-700',7),
  ('appliances','Appliances','🏠','from-teal-400 to-emerald-600',8)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.vendors (name, slug, rating, emoji) VALUES
  ('SoundHub NG','soundhub-ng',4.8,'🎧'),
  ('KickStreet','kickstreet',4.7,'👟'),
  ('TimePiece','timepiece',4.9,'⌚'),
  ('MegaTech','megatech',4.6,'📺'),
  ('GlowLab','glowlab',4.9,'🧴'),
  ('Roam Co.','roam-co',4.4,'🎒'),
  ('Aurum','aurum',4.9,'💎'),
  ('ChargeIt','chargeit',4.3,'🔋')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.products (vendor_id, category_slug, name, slug, price_kobo, old_price_kobo, emoji, rating, sold) VALUES
  ((SELECT id FROM public.vendors WHERE slug='soundhub-ng'),'electronics','Wireless Earbuds Pro','wireless-earbuds-pro',2450000,3200000,'🎧',4.8,1240),
  ((SELECT id FROM public.vendors WHERE slug='kickstreet'),'fashion','Men''s Premium Sneakers','mens-premium-sneakers',3890000,4900000,'👟',4.6,845),
  ((SELECT id FROM public.vendors WHERE slug='timepiece'),'watches','Classic Leather Watch','classic-leather-watch',5200000,7000000,'⌚',4.9,412),
  ((SELECT id FROM public.vendors WHERE slug='megatech'),'electronics','Smart 4K Android TV','smart-4k-android-tv',28500000,32000000,'📺',4.7,180),
  ((SELECT id FROM public.vendors WHERE slug='glowlab'),'beauty','Hydrating Face Serum','hydrating-face-serum',850000,1200000,'🧴',4.5,2104),
  ((SELECT id FROM public.vendors WHERE slug='roam-co'),'fashion','Duffel Travel Bag','duffel-travel-bag',1890000,2400000,'🎒',4.4,322),
  ((SELECT id FROM public.vendors WHERE slug='aurum'),'jewellery','Gold Chain Necklace','gold-chain-necklace',14500000,18000000,'💎',4.9,96),
  ((SELECT id FROM public.vendors WHERE slug='chargeit'),'phones','Wireless Phone Charger','wireless-phone-charger',1250000,1600000,'🔋',4.3,678),
  ((SELECT id FROM public.vendors WHERE slug='glowlab'),'beauty','Matte Lipstick Set','matte-lipstick-set',650000,950000,'💄',4.6,540),
  ((SELECT id FROM public.vendors WHERE slug='megatech'),'appliances','Air Fryer 5L','air-fryer-5l',8500000,11000000,'🍟',4.7,210),
  ((SELECT id FROM public.vendors WHERE slug='chargeit'),'phones','Smartphone X12 128GB','smartphone-x12-128',32500000,38000000,'📱',4.6,156),
  ((SELECT id FROM public.vendors WHERE slug='megatech'),'groceries','Rice 50kg Bag','rice-50kg',7800000,8500000,'🌾',4.8,920)
ON CONFLICT (slug) DO NOTHING;
