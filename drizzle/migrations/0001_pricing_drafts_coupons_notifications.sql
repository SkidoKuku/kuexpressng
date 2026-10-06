-- 1. Pricing drafts + markups
ALTER TABLE public.bill_pricing
  ADD COLUMN IF NOT EXISTS markup_type text NOT NULL DEFAULT 'percent' CHECK (markup_type IN ('percent','fixed')),
  ADD COLUMN IF NOT EXISTS markup_value numeric(12,2) NOT NULL DEFAULT 0 CHECK (markup_value >= 0),
  ADD COLUMN IF NOT EXISTS draft_sell_price_kobo bigint CHECK (draft_sell_price_kobo IS NULL OR draft_sell_price_kobo > 0),
  ADD COLUMN IF NOT EXISTS published_at timestamptz;

CREATE OR REPLACE FUNCTION public.apply_bill_markup(_service text, _network text, _markup_type text, _markup_value numeric, _ids uuid[] DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  IF _markup_type NOT IN ('percent','fixed') OR _markup_value < 0 THEN RAISE EXCEPTION 'Invalid markup'; END IF;
  UPDATE public.bill_pricing SET
    markup_type = _markup_type,
    markup_value = _markup_value,
    draft_sell_price_kobo = CASE WHEN _markup_type = 'percent'
      THEN (ceil(cost_price_kobo * (1 + _markup_value / 100) / 100.0) * 100)::bigint
      ELSE cost_price_kobo + round(_markup_value * 100)::bigint END
  WHERE service = _service AND lower(network) = lower(_network) AND cost_price_kobo IS NOT NULL
    AND (_ids IS NULL OR id = ANY(_ids));
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.publish_bill_pricing(_service text, _network text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  UPDATE public.bill_pricing SET sell_price_kobo = draft_sell_price_kobo, draft_sell_price_kobo = NULL, published_at = now()
  WHERE service = _service AND lower(network) = lower(_network) AND draft_sell_price_kobo IS NOT NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.apply_bill_markup(text,text,text,numeric,uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.publish_bill_pricing(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_bill_markup(text,text,text,numeric,uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.publish_bill_pricing(text,text) TO service_role;

-- 2. Coupons: wider scope + announcements
ALTER TABLE public.bill_coupons DROP CONSTRAINT IF EXISTS bill_coupons_service_scope_check;
ALTER TABLE public.bill_coupons ADD CONSTRAINT bill_coupons_service_scope_check
  CHECK (service_scope IS NULL OR service_scope IN ('airtime','data','electricity','tv','internet','betting','marketplace'));
ALTER TABLE public.bill_coupons
  ADD COLUMN IF NOT EXISTS announce boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS banner_title text,
  ADD COLUMN IF NOT EXISTS banner_message text,
  ADD COLUMN IF NOT EXISTS banner_image_url text,
  ADD COLUMN IF NOT EXISTS notify_users boolean NOT NULL DEFAULT false;
GRANT SELECT ON public.bill_coupons TO anon;
CREATE POLICY "Anyone can view announced coupons" ON public.bill_coupons FOR SELECT TO anon, authenticated
  USING (is_active AND announce AND starts_at <= now() AND (expires_at IS NULL OR expires_at > now()));
ALTER PUBLICATION supabase_realtime ADD TABLE public.bill_coupons;

ALTER TABLE public.bill_coupon_redemptions
  ADD COLUMN IF NOT EXISTS order_id uuid UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS wallet_tx_id uuid UNIQUE;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS coupon_id uuid REFERENCES public.bill_coupons(id),
  ADD COLUMN IF NOT EXISTS discount_kobo bigint NOT NULL DEFAULT 0;

-- 3. Notifications (broadcast when user_id is null)
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  kind text NOT NULL DEFAULT 'general',
  title text NOT NULL,
  body text,
  link text,
  coupon_id uuid REFERENCES public.bill_coupons(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own and broadcast notifications" ON public.notifications FOR SELECT TO authenticated
  USING (user_id IS NULL OR user_id = auth.uid());
CREATE INDEX notifications_user_created ON public.notifications (user_id, created_at DESC);
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- 4. Shop checkout with coupon
DROP FUNCTION IF EXISTS public.place_order_from_cart(uuid,text,text,text,text,text,text,text);
CREATE FUNCTION public.place_order_from_cart(_user_id uuid, _delivery_name text, _delivery_phone text, _delivery_address text, _delivery_city text, _delivery_state text, _notes text DEFAULT NULL::text, _payment_method text DEFAULT 'wallet'::text, _coupon_code text DEFAULT NULL::text)
 RETURNS orders LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  subtotal bigint := 0; shipping bigint := 0; total bigint := 0;
  fee_bps int := 500; hold_days int := 7;
  o public.orders; tx public.wallet_transactions;
  r RECORD; item public.order_items;
  coupon_result jsonb; coupon_uuid uuid; discount bigint := 0;
BEGIN
  SELECT COALESCE(SUM(p.price_kobo * c.qty), 0) INTO subtotal
  FROM public.cart_items c JOIN public.products p ON p.id = c.product_id AND p.is_active = true
  WHERE c.user_id = _user_id;
  IF subtotal = 0 THEN RAISE EXCEPTION 'Cart is empty'; END IF;
  shipping := CASE WHEN subtotal >= 2500000 THEN 0 ELSE 150000 END;
  total := subtotal + shipping;

  IF nullif(trim(COALESCE(_coupon_code,'')),'') IS NOT NULL THEN
    coupon_result := public.preview_bill_coupon(_coupon_code,_user_id,'marketplace','',total);
    IF NOT COALESCE((coupon_result->>'ok')::boolean,false) THEN RAISE EXCEPTION '%', coupon_result->>'message'; END IF;
    coupon_uuid := (coupon_result->>'coupon_id')::uuid;
    discount := (coupon_result->>'discount_kobo')::bigint;
  END IF;

  INSERT INTO public.orders (user_id, subtotal_kobo, shipping_kobo, total_kobo, payment_method,
    delivery_name, delivery_phone, delivery_address, delivery_city, delivery_state, notes, coupon_id, discount_kobo)
  VALUES (_user_id, subtotal, shipping, total - discount, _payment_method,
    _delivery_name, _delivery_phone, _delivery_address, _delivery_city, _delivery_state, _notes, coupon_uuid, discount)
  RETURNING * INTO o;

  FOR r IN
    SELECT p.id AS product_id, p.vendor_id, p.name, p.emoji, p.price_kobo, c.qty
    FROM public.cart_items c JOIN public.products p ON p.id = c.product_id AND p.is_active = true
    WHERE c.user_id = _user_id
  LOOP
    INSERT INTO public.order_items (order_id, product_id, vendor_id, name, emoji, unit_price_kobo, qty, line_total_kobo, platform_fee_kobo, vendor_payout_kobo)
    VALUES (o.id, r.product_id, r.vendor_id, r.name, r.emoji, r.price_kobo, r.qty, r.price_kobo * r.qty,
      ((r.price_kobo * r.qty) * fee_bps) / 10000,
      (r.price_kobo * r.qty) - ((r.price_kobo * r.qty) * fee_bps) / 10000)
    RETURNING * INTO item;
    UPDATE public.products SET sold = sold + r.qty WHERE id = r.product_id;
    INSERT INTO public.pending_payouts (seller_id, vendor_id, order_id, order_item_id, gross_kobo, fee_kobo, net_kobo, hold_until)
    SELECT v.owner_id, v.id, o.id, item.id, item.line_total_kobo, item.platform_fee_kobo, item.vendor_payout_kobo, now() + (hold_days || ' days')::interval
    FROM public.vendors v
    WHERE v.id = r.vendor_id AND v.owner_id IS NOT NULL AND item.vendor_payout_kobo > 0
      AND EXISTS (SELECT 1 FROM public.wallets w WHERE w.user_id = v.owner_id);
  END LOOP;

  IF _payment_method = 'wallet' THEN
    SELECT * INTO tx FROM public.wallet_transact(
      _user_id, 'debit'::tx_type, 'marketplace'::tx_category,
      total - discount, 'Order ' || o.order_code, 'Marketplace purchase',
      jsonb_build_object('order_id', o.id, 'order_code', o.order_code, 'original_amount_kobo', total, 'discount_kobo', discount, 'coupon_id', coupon_uuid));
    UPDATE public.orders SET wallet_tx_id = tx.id WHERE id = o.id RETURNING * INTO o;
  ELSE
    RAISE EXCEPTION 'Payment method % not yet supported', _payment_method;
  END IF;

  IF coupon_uuid IS NOT NULL THEN
    INSERT INTO public.bill_coupon_redemptions (coupon_id, user_id, order_id, discount_kobo) VALUES (coupon_uuid, _user_id, o.id, discount);
  END IF;

  DELETE FROM public.cart_items WHERE user_id = _user_id;
  RETURN o;
END $function$;
REVOKE ALL ON FUNCTION public.place_order_from_cart(uuid,text,text,text,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_order_from_cart(uuid,text,text,text,text,text,text,text,text) TO service_role;

-- 5. TV / Internet / Betting payment with coupon
CREATE OR REPLACE FUNCTION public.pay_other_bill(_user_id uuid, _category text, _provider text, _recipient text, _amount_kobo bigint, _coupon_code text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  coupon_result jsonb; coupon_uuid uuid; discount bigint := 0; tx public.wallet_transactions;
BEGIN
  IF _category NOT IN ('tv','internet','betting') THEN RAISE EXCEPTION 'Unsupported bill type'; END IF;
  IF _amount_kobo < 10000 THEN RAISE EXCEPTION 'Minimum amount is ₦100'; END IF;
  IF nullif(trim(COALESCE(_coupon_code,'')),'') IS NOT NULL THEN
    coupon_result := public.preview_bill_coupon(_coupon_code,_user_id,_category,_provider,_amount_kobo);
    IF NOT COALESCE((coupon_result->>'ok')::boolean,false) THEN RAISE EXCEPTION '%', coupon_result->>'message'; END IF;
    coupon_uuid := (coupon_result->>'coupon_id')::uuid;
    discount := (coupon_result->>'discount_kobo')::bigint;
  END IF;
  SELECT * INTO tx FROM public.wallet_transact(_user_id,'debit'::public.tx_type,_category::public.tx_category,
    _amount_kobo - discount, _provider || ' ' || _category, 'To ' || _recipient,
    jsonb_build_object('provider',_provider,'recipient',_recipient,'original_amount_kobo',_amount_kobo,'discount_kobo',discount,'coupon_id',coupon_uuid));
  IF coupon_uuid IS NOT NULL THEN
    INSERT INTO public.bill_coupon_redemptions (coupon_id, user_id, wallet_tx_id, discount_kobo) VALUES (coupon_uuid, _user_id, tx.id, discount);
  END IF;
  RETURN jsonb_build_object('transaction_id', tx.id, 'charged_amount_kobo', _amount_kobo - discount, 'discount_kobo', discount);
END $$;
REVOKE ALL ON FUNCTION public.pay_other_bill(uuid,text,text,text,bigint,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pay_other_bill(uuid,text,text,text,bigint,text) TO service_role;

NOTIFY pgrst, 'reload schema';