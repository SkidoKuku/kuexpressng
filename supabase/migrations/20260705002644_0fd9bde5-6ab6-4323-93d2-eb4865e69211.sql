
-- 1) Pending payouts table
CREATE TABLE public.pending_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  order_item_id UUID REFERENCES public.order_items(id) ON DELETE SET NULL,
  gross_kobo BIGINT NOT NULL CHECK (gross_kobo >= 0),
  fee_kobo BIGINT NOT NULL CHECK (fee_kobo >= 0),
  net_kobo BIGINT NOT NULL CHECK (net_kobo >= 0),
  hold_until TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'holding' CHECK (status IN ('holding','released','cancelled')),
  released_at TIMESTAMPTZ,
  released_tx_id UUID REFERENCES public.wallet_transactions(id) ON DELETE SET NULL,
  released_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX pending_payouts_seller_status_idx ON public.pending_payouts(seller_id, status);
CREATE INDEX pending_payouts_due_idx ON public.pending_payouts(status, hold_until);

GRANT SELECT ON public.pending_payouts TO authenticated;
GRANT ALL ON public.pending_payouts TO service_role;

ALTER TABLE public.pending_payouts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Sellers view own pending payouts"
  ON public.pending_payouts FOR SELECT TO authenticated
  USING (auth.uid() = seller_id OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER pending_payouts_updated_at
  BEFORE UPDATE ON public.pending_payouts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2) Replace place_order_from_cart: create pending_payouts instead of instant wallet credit
CREATE OR REPLACE FUNCTION public.place_order_from_cart(
  _user_id uuid, _delivery_name text, _delivery_phone text, _delivery_address text,
  _delivery_city text, _delivery_state text, _notes text DEFAULT NULL::text,
  _payment_method text DEFAULT 'wallet'::text
)
RETURNS orders
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  subtotal bigint := 0; shipping bigint := 0; total bigint := 0;
  fee_bps int := 500;
  hold_days int := 7;
  o public.orders; tx public.wallet_transactions;
  r RECORD; item public.order_items;
BEGIN
  SELECT COALESCE(SUM(p.price_kobo * c.qty), 0) INTO subtotal
  FROM public.cart_items c
  JOIN public.products p ON p.id = c.product_id AND p.is_active = true
  WHERE c.user_id = _user_id;

  IF subtotal = 0 THEN RAISE EXCEPTION 'Cart is empty'; END IF;
  shipping := CASE WHEN subtotal >= 2500000 THEN 0 ELSE 150000 END;
  total := subtotal + shipping;

  INSERT INTO public.orders (
    user_id, subtotal_kobo, shipping_kobo, total_kobo, payment_method,
    delivery_name, delivery_phone, delivery_address, delivery_city, delivery_state, notes
  ) VALUES (
    _user_id, subtotal, shipping, total, _payment_method,
    _delivery_name, _delivery_phone, _delivery_address, _delivery_city, _delivery_state, _notes
  ) RETURNING * INTO o;

  FOR r IN
    SELECT p.id AS product_id, p.vendor_id, p.name, p.emoji, p.price_kobo, c.qty
    FROM public.cart_items c
    JOIN public.products p ON p.id = c.product_id AND p.is_active = true
    WHERE c.user_id = _user_id
  LOOP
    INSERT INTO public.order_items (
      order_id, product_id, vendor_id, name, emoji,
      unit_price_kobo, qty, line_total_kobo,
      platform_fee_kobo, vendor_payout_kobo
    ) VALUES (
      o.id, r.product_id, r.vendor_id, r.name, r.emoji,
      r.price_kobo, r.qty, r.price_kobo * r.qty,
      ((r.price_kobo * r.qty) * fee_bps) / 10000,
      (r.price_kobo * r.qty) - ((r.price_kobo * r.qty) * fee_bps) / 10000
    ) RETURNING * INTO item;

    UPDATE public.products SET sold = sold + r.qty WHERE id = r.product_id;

    -- Create a pending_payouts row for the vendor owner (if any)
    INSERT INTO public.pending_payouts (seller_id, vendor_id, order_id, order_item_id, gross_kobo, fee_kobo, net_kobo, hold_until)
    SELECT v.owner_id, v.id, o.id, item.id, item.line_total_kobo, item.platform_fee_kobo, item.vendor_payout_kobo, now() + (hold_days || ' days')::interval
    FROM public.vendors v
    WHERE v.id = r.vendor_id AND v.owner_id IS NOT NULL AND item.vendor_payout_kobo > 0
      AND EXISTS (SELECT 1 FROM public.wallets w WHERE w.user_id = v.owner_id);
  END LOOP;

  IF _payment_method = 'wallet' THEN
    SELECT * INTO tx FROM public.wallet_transact(
      _user_id, 'debit'::tx_type, 'marketplace'::tx_category,
      total, 'Order ' || o.order_code, 'Marketplace purchase',
      jsonb_build_object('order_id', o.id, 'order_code', o.order_code)
    );
    UPDATE public.orders SET wallet_tx_id = tx.id WHERE id = o.id RETURNING * INTO o;
  ELSE
    RAISE EXCEPTION 'Payment method % not yet supported', _payment_method;
  END IF;

  DELETE FROM public.cart_items WHERE user_id = _user_id;
  RETURN o;
END $function$;

-- 3) Release a single pending payout (early release by seller, or admin)
CREATE OR REPLACE FUNCTION public.release_pending_payout(_payout_id uuid, _reason text DEFAULT 'Early release')
RETURNS public.pending_payouts
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  pp public.pending_payouts;
  tx public.wallet_transactions;
  actor uuid;
  is_admin boolean := false;
  order_code text;
BEGIN
  BEGIN actor := auth.uid(); EXCEPTION WHEN OTHERS THEN actor := NULL; END;

  SELECT * INTO pp FROM public.pending_payouts WHERE id = _payout_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payout not found'; END IF;
  IF pp.status <> 'holding' THEN RAISE EXCEPTION 'Payout is % (already processed)', pp.status; END IF;

  IF actor IS NOT NULL THEN
    SELECT public.has_role(actor, 'admin'::app_role) INTO is_admin;
  END IF;

  IF actor IS NOT NULL AND actor <> pp.seller_id AND NOT is_admin THEN
    RAISE EXCEPTION 'Not authorized to release this payout';
  END IF;

  SELECT o.order_code INTO order_code FROM public.orders o WHERE o.id = pp.order_id;

  SELECT * INTO tx FROM public.wallet_transact(
    pp.seller_id, 'credit'::tx_type, 'sale_payout'::tx_category,
    pp.net_kobo,
    'Sale payout · ' || COALESCE(order_code, pp.order_id::text),
    'Earnings released from 7-day hold (net of 5% platform fee)',
    jsonb_build_object('order_id', pp.order_id, 'pending_payout_id', pp.id, 'released_early', pp.hold_until > now())
  );

  UPDATE public.pending_payouts
    SET status = 'released', released_at = now(), released_tx_id = tx.id, released_reason = _reason
    WHERE id = pp.id
    RETURNING * INTO pp;
  RETURN pp;
END $$;

-- 4) Bulk release of all due payouts (called by cron)
CREATE OR REPLACE FUNCTION public.release_due_pending_payouts()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  rec RECORD; released_count int := 0;
BEGIN
  FOR rec IN
    SELECT id FROM public.pending_payouts
    WHERE status = 'holding' AND hold_until <= now()
    ORDER BY hold_until ASC
    LIMIT 500
  LOOP
    BEGIN
      PERFORM public.release_pending_payout(rec.id, 'Auto-release after 7-day hold');
      released_count := released_count + 1;
    EXCEPTION WHEN OTHERS THEN
      -- Skip failures; leave row in holding and continue
      NULL;
    END;
  END LOOP;
  RETURN released_count;
END $$;

-- 5) Aggregated view of a seller's pending totals (used by dashboard)
CREATE OR REPLACE FUNCTION public.get_seller_pending_totals(_seller_id uuid)
RETURNS TABLE(pending_kobo bigint, releasable_kobo bigint, pending_count int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT
    COALESCE(SUM(net_kobo) FILTER (WHERE status='holding'), 0)::bigint,
    COALESCE(SUM(net_kobo) FILTER (WHERE status='holding' AND hold_until <= now()), 0)::bigint,
    COUNT(*) FILTER (WHERE status='holding')::int
  FROM public.pending_payouts WHERE seller_id = _seller_id;
$$;

-- 6) Schedule automatic release every 10 minutes
CREATE EXTENSION IF NOT EXISTS pg_cron;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'release-due-payouts') THEN
    PERFORM cron.unschedule('release-due-payouts');
  END IF;
  PERFORM cron.schedule(
    'release-due-payouts',
    '*/10 * * * *',
    $cron$ SELECT public.release_due_pending_payouts(); $cron$
  );
END $$;
