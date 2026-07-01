
-- Fix storage policies: use objects.name instead of v.name
DROP POLICY IF EXISTS "Vendor owners upload product-images" ON storage.objects;
DROP POLICY IF EXISTS "Vendor owners update product-images" ON storage.objects;
DROP POLICY IF EXISTS "Vendor owners delete product-images" ON storage.objects;

CREATE POLICY "Vendor owners upload product-images" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'product-images'
  AND EXISTS (
    SELECT 1 FROM public.vendors v
    WHERE v.id::text = (storage.foldername(storage.objects.name))[1]
      AND v.owner_id = auth.uid()
  )
);

CREATE POLICY "Vendor owners update product-images" ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'product-images'
  AND EXISTS (
    SELECT 1 FROM public.vendors v
    WHERE v.id::text = (storage.foldername(storage.objects.name))[1]
      AND v.owner_id = auth.uid()
  )
);

CREATE POLICY "Vendor owners delete product-images" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'product-images'
  AND EXISTS (
    SELECT 1 FROM public.vendors v
    WHERE v.id::text = (storage.foldername(storage.objects.name))[1]
      AND v.owner_id = auth.uid()
  )
);

-- Orders: block direct client inserts/updates; writes only via SECURITY DEFINER RPC
CREATE POLICY "Orders no direct insert" ON public.orders
FOR INSERT TO authenticated WITH CHECK (false);
CREATE POLICY "Orders no direct update" ON public.orders
FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

-- Paystack transactions: block direct client writes
CREATE POLICY "Paystack tx no direct insert" ON public.paystack_transactions
FOR INSERT TO authenticated WITH CHECK (false);
CREATE POLICY "Paystack tx no direct update" ON public.paystack_transactions
FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
CREATE POLICY "Paystack tx no direct delete" ON public.paystack_transactions
FOR DELETE TO authenticated USING (false);

-- Wallet transactions: block direct client writes
CREATE POLICY "Wallet tx no direct insert" ON public.wallet_transactions
FOR INSERT TO authenticated WITH CHECK (false);
CREATE POLICY "Wallet tx no direct update" ON public.wallet_transactions
FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
CREATE POLICY "Wallet tx no direct delete" ON public.wallet_transactions
FOR DELETE TO authenticated USING (false);

-- Wallets: block direct client writes (created by trigger, mutated by RPC)
CREATE POLICY "Wallets no direct insert" ON public.wallets
FOR INSERT TO authenticated WITH CHECK (false);
CREATE POLICY "Wallets no direct update" ON public.wallets
FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
CREATE POLICY "Wallets no direct delete" ON public.wallets
FOR DELETE TO authenticated USING (false);

-- Revoke EXECUTE on SECURITY DEFINER money-moving functions from public/anon/authenticated.
-- These are invoked only by server code via service_role.
REVOKE ALL ON FUNCTION public.wallet_transact(uuid, tx_type, tx_category, bigint, text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wallet_transfer(uuid, text, bigint, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.place_order_from_cart(uuid, text, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_transact(uuid, tx_type, tx_category, bigint, text, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.wallet_transfer(uuid, text, bigint, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.place_order_from_cart(uuid, text, text, text, text, text, text, text) TO service_role;
