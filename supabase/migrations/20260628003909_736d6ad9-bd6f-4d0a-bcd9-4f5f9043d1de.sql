-- 1. Product photo
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS image_url TEXT;

-- 2. Order item fee/payout breakdown
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS platform_fee_kobo BIGINT NOT NULL DEFAULT 0;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS vendor_payout_kobo BIGINT NOT NULL DEFAULT 0;

-- 3. New wallet tx category (must be in its own migration before any function references it)
ALTER TYPE public.tx_category ADD VALUE IF NOT EXISTS 'sale_payout';

-- 4. Sellers can see order items sold from their vendor
DROP POLICY IF EXISTS "Vendor owners view own order_items" ON public.order_items;
CREATE POLICY "Vendor owners view own order_items"
  ON public.order_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = order_items.vendor_id AND v.owner_id = auth.uid()));