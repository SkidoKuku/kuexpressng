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
  fee_bps int := 500; -- 5.00% platform fee
  o public.orders;
  tx public.wallet_transactions;
  r RECORD;
  payout RECORD;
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

  -- Snapshot items with fee & payout breakdown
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
    );
    UPDATE public.products SET sold = sold + r.qty WHERE id = r.product_id;
  END LOOP;

  -- Debit buyer wallet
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

  -- Credit each vendor owner's wallet with their net payout for this order
  FOR payout IN
    SELECT v.owner_id, SUM(oi.vendor_payout_kobo) AS amount
    FROM public.order_items oi
    JOIN public.vendors v ON v.id = oi.vendor_id
    WHERE oi.order_id = o.id AND v.owner_id IS NOT NULL
    GROUP BY v.owner_id
    HAVING SUM(oi.vendor_payout_kobo) > 0
  LOOP
    -- Only credit if vendor owner has a wallet row (they should via handle_new_user)
    IF EXISTS (SELECT 1 FROM public.wallets WHERE user_id = payout.owner_id) THEN
      PERFORM public.wallet_transact(
        payout.owner_id, 'credit'::tx_type, 'sale_payout'::tx_category,
        payout.amount, 'Sale payout · ' || o.order_code,
        'Earnings from marketplace sale (net of 5% platform fee)',
        jsonb_build_object('order_id', o.id, 'order_code', o.order_code, 'buyer_id', _user_id)
      );
    END IF;
  END LOOP;

  DELETE FROM public.cart_items WHERE user_id = _user_id;
  RETURN o;
END $$;

REVOKE EXECUTE ON FUNCTION public.place_order_from_cart(uuid, text, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;