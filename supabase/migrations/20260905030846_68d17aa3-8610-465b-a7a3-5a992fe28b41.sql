CREATE TABLE public.bill_pricing (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service text NOT NULL CHECK (service IN ('airtime','data','electricity')),
  network text NOT NULL,
  provider text NOT NULL DEFAULT 'clubkonnect',
  plan_code text,
  label text NOT NULL,
  size_label text,
  validity_label text,
  preset_amount_kobo bigint,
  cost_price_kobo bigint,
  sell_price_kobo bigint,
  discount_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 100),
  min_amount_kobo bigint,
  max_amount_kobo bigint,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (preset_amount_kobo IS NULL OR preset_amount_kobo > 0),
  CHECK (cost_price_kobo IS NULL OR cost_price_kobo > 0),
  CHECK (sell_price_kobo IS NULL OR sell_price_kobo > 0),
  CHECK (min_amount_kobo IS NULL OR min_amount_kobo > 0),
  CHECK (max_amount_kobo IS NULL OR max_amount_kobo > 0)
);
GRANT SELECT ON public.bill_pricing TO anon, authenticated;
GRANT ALL ON public.bill_pricing TO service_role;
ALTER TABLE public.bill_pricing ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view active bill pricing" ON public.bill_pricing FOR SELECT TO anon, authenticated USING (is_active = true);
CREATE POLICY "Admins can view all bill pricing" ON public.bill_pricing FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE UNIQUE INDEX bill_pricing_catalog_key ON public.bill_pricing (service, network, COALESCE(plan_code,''), COALESCE(preset_amount_kobo,0));
CREATE INDEX bill_pricing_active_lookup ON public.bill_pricing (service, network, is_active, sort_order);
CREATE TRIGGER bill_pricing_updated_at BEFORE UPDATE ON public.bill_pricing FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.bill_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code = upper(code)),
  description text,
  discount_type text NOT NULL CHECK (discount_type IN ('percent','fixed')),
  discount_value numeric(12,2) NOT NULL CHECK (discount_value > 0),
  service_scope text CHECK (service_scope IS NULL OR service_scope IN ('airtime','data','electricity')),
  network_scope text,
  min_spend_kobo bigint NOT NULL DEFAULT 0 CHECK (min_spend_kobo >= 0),
  max_discount_kobo bigint CHECK (max_discount_kobo IS NULL OR max_discount_kobo > 0),
  usage_limit integer CHECK (usage_limit IS NULL OR usage_limit > 0),
  per_user_limit integer NOT NULL DEFAULT 1 CHECK (per_user_limit > 0),
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (discount_type <> 'percent' OR discount_value <= 100),
  CHECK (expires_at IS NULL OR expires_at > starts_at)
);
GRANT SELECT ON public.bill_coupons TO authenticated;
GRANT ALL ON public.bill_coupons TO service_role;
ALTER TABLE public.bill_coupons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage coupon catalog" ON public.bill_coupons FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE TRIGGER bill_coupons_updated_at BEFORE UPDATE ON public.bill_coupons FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.bill_coupon_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES public.bill_coupons(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  vtu_transaction_id uuid UNIQUE REFERENCES public.vtu_transactions(id) ON DELETE CASCADE,
  discount_kobo bigint NOT NULL CHECK (discount_kobo > 0),
  status text NOT NULL DEFAULT 'applied' CHECK (status IN ('applied','voided')),
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz
);
GRANT SELECT ON public.bill_coupon_redemptions TO authenticated;
GRANT ALL ON public.bill_coupon_redemptions TO service_role;
ALTER TABLE public.bill_coupon_redemptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own coupon redemptions" ON public.bill_coupon_redemptions FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins view all coupon redemptions" ON public.bill_coupon_redemptions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE INDEX bill_coupon_redemptions_usage ON public.bill_coupon_redemptions (coupon_id, user_id, status);

ALTER TABLE public.vtu_transactions
  ADD COLUMN pricing_id uuid REFERENCES public.bill_pricing(id),
  ADD COLUMN coupon_id uuid REFERENCES public.bill_coupons(id),
  ADD COLUMN original_amount_kobo bigint,
  ADD COLUMN discount_kobo bigint NOT NULL DEFAULT 0,
  ADD COLUMN charged_amount_kobo bigint;

CREATE OR REPLACE FUNCTION public.preview_bill_coupon(
  _code text,
  _user_id uuid,
  _service text,
  _network text,
  _amount_kobo bigint
) RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c public.bill_coupons;
  used_total integer;
  used_user integer;
  discount bigint;
BEGIN
  SELECT * INTO c FROM public.bill_coupons WHERE code = upper(trim(_code)) AND is_active = true;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','invalid','message','Coupon code is not valid'); END IF;
  IF now() < c.starts_at OR (c.expires_at IS NOT NULL AND now() >= c.expires_at) THEN RETURN jsonb_build_object('ok',false,'reason','expired','message','Coupon has expired'); END IF;
  IF c.service_scope IS NOT NULL AND c.service_scope <> _service THEN RETURN jsonb_build_object('ok',false,'reason','service','message','Coupon does not apply to this service'); END IF;
  IF c.network_scope IS NOT NULL AND lower(c.network_scope) <> lower(_network) THEN RETURN jsonb_build_object('ok',false,'reason','network','message','Coupon does not apply to this provider'); END IF;
  IF _amount_kobo < c.min_spend_kobo THEN RETURN jsonb_build_object('ok',false,'reason','minimum','message','Payment does not meet the coupon minimum'); END IF;
  SELECT count(*) INTO used_total FROM public.bill_coupon_redemptions WHERE coupon_id = c.id AND status = 'applied';
  SELECT count(*) INTO used_user FROM public.bill_coupon_redemptions WHERE coupon_id = c.id AND user_id = _user_id AND status = 'applied';
  IF c.usage_limit IS NOT NULL AND used_total >= c.usage_limit THEN RETURN jsonb_build_object('ok',false,'reason','limit','message','Coupon usage limit has been reached'); END IF;
  IF used_user >= c.per_user_limit THEN RETURN jsonb_build_object('ok',false,'reason','user_limit','message','You have already used this coupon'); END IF;
  discount := CASE WHEN c.discount_type = 'percent' THEN round(_amount_kobo * c.discount_value / 100)::bigint ELSE c.discount_value::bigint END;
  discount := LEAST(discount, COALESCE(c.max_discount_kobo, discount), GREATEST(_amount_kobo - 100, 0));
  IF discount <= 0 THEN RETURN jsonb_build_object('ok',false,'reason','zero','message','Coupon cannot be applied to this amount'); END IF;
  RETURN jsonb_build_object('ok',true,'coupon_id',c.id,'code',c.code,'discount_kobo',discount,'payable_kobo',_amount_kobo-discount,'message','Coupon applied');
END $$;
REVOKE ALL ON FUNCTION public.preview_bill_coupon(text,uuid,text,text,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.preview_bill_coupon(text,uuid,text,text,bigint) TO service_role;

CREATE OR REPLACE FUNCTION public.start_bill_purchase(
  _user_id uuid,
  _provider text,
  _service text,
  _network text,
  _recipient text,
  _reference text,
  _pricing_id uuid,
  _requested_amount_kobo bigint,
  _coupon_code text,
  _request_payload jsonb,
  _title text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.bill_pricing;
  base_amount bigint;
  pricing_discount bigint := 0;
  coupon_result jsonb;
  coupon_uuid uuid;
  coupon_discount bigint := 0;
  payable bigint;
  tx public.wallet_transactions;
  purchase public.vtu_transactions;
BEGIN
  IF _service NOT IN ('airtime','data','electricity') THEN RAISE EXCEPTION 'Unsupported bill service'; END IF;
  IF _pricing_id IS NOT NULL THEN
    SELECT * INTO p FROM public.bill_pricing WHERE id = _pricing_id AND is_active = true FOR SHARE;
    IF NOT FOUND OR p.service <> _service OR lower(p.network) <> lower(_network) THEN RAISE EXCEPTION 'Selected price is no longer available'; END IF;
  END IF;
  IF _service = 'data' THEN
    IF p.id IS NULL OR p.sell_price_kobo IS NULL THEN RAISE EXCEPTION 'Select a valid data plan'; END IF;
    base_amount := p.sell_price_kobo;
  ELSIF _service = 'airtime' THEN
    IF p.id IS NULL OR p.preset_amount_kobo IS NULL THEN RAISE EXCEPTION 'Select a valid airtime amount'; END IF;
    base_amount := p.preset_amount_kobo;
    pricing_discount := round(base_amount * p.discount_percent / 100)::bigint;
  ELSE
    IF _requested_amount_kobo < 50000 OR _requested_amount_kobo > 50000000 THEN RAISE EXCEPTION 'Electricity amount is outside the allowed range'; END IF;
    base_amount := _requested_amount_kobo;
  END IF;
  payable := base_amount - pricing_discount;
  IF nullif(trim(_coupon_code),'') IS NOT NULL THEN
    coupon_result := public.preview_bill_coupon(_coupon_code,_user_id,_service,_network,payable);
    IF NOT COALESCE((coupon_result->>'ok')::boolean,false) THEN RAISE EXCEPTION '%', coupon_result->>'message'; END IF;
    coupon_uuid := (coupon_result->>'coupon_id')::uuid;
    coupon_discount := (coupon_result->>'discount_kobo')::bigint;
    payable := payable - coupon_discount;
  END IF;
  SELECT * INTO tx FROM public.wallet_transact(
    _user_id,'debit'::public.tx_type,_service::public.tx_category,payable,_title,
    'Bill payment to ' || _recipient,
    jsonb_build_object('provider',_provider,'reference',_reference,'original_amount_kobo',base_amount,'discount_kobo',pricing_discount+coupon_discount)
  );
  INSERT INTO public.vtu_transactions(user_id,provider,service,network,amount_kobo,recipient,reference,status,request_payload,wallet_tx_id,pricing_id,coupon_id,original_amount_kobo,discount_kobo,charged_amount_kobo)
  VALUES (_user_id,_provider,_service,NULLIF(_network,''),payable,_recipient,_reference,'pending',_request_payload,tx.id,p.id,coupon_uuid,base_amount,pricing_discount+coupon_discount,payable)
  RETURNING * INTO purchase;
  IF coupon_uuid IS NOT NULL THEN
    INSERT INTO public.bill_coupon_redemptions(coupon_id,user_id,vtu_transaction_id,discount_kobo)
    VALUES (coupon_uuid,_user_id,purchase.id,coupon_discount);
  END IF;
  RETURN jsonb_build_object('transaction_id',purchase.id,'wallet_tx_id',tx.id,'original_amount_kobo',base_amount,'discount_kobo',pricing_discount+coupon_discount,'charged_amount_kobo',payable,'pricing_discount_kobo',pricing_discount,'coupon_discount_kobo',coupon_discount);
END $$;
REVOKE ALL ON FUNCTION public.start_bill_purchase(uuid,text,text,text,text,text,uuid,bigint,text,jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_bill_purchase(uuid,text,text,text,text,text,uuid,bigint,text,jsonb,text) TO service_role;

CREATE OR REPLACE FUNCTION public.refund_bill_purchase(_transaction_id uuid, _reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  purchase public.vtu_transactions;
  refund public.wallet_transactions;
BEGIN
  SELECT * INTO purchase FROM public.vtu_transactions WHERE id = _transaction_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Bill transaction not found'; END IF;
  IF purchase.refund_tx_id IS NOT NULL OR purchase.status = 'refunded' THEN
    RETURN jsonb_build_object('ok',true,'already',true,'refund_tx_id',purchase.refund_tx_id);
  END IF;
  SELECT * INTO refund FROM public.wallet_transact(
    purchase.user_id,'credit'::public.tx_type,'refund'::public.tx_category,
    COALESCE(purchase.charged_amount_kobo,purchase.amount_kobo),
    'Refund — ' || purchase.service,
    'Failed bill payment ' || purchase.reference,
    jsonb_build_object('reference',purchase.reference,'reason',_reason,'vtu_transaction_id',purchase.id)
  );
  UPDATE public.vtu_transactions SET status='refunded',refund_tx_id=refund.id,error_message=_reason,updated_at=now() WHERE id=purchase.id;
  UPDATE public.bill_coupon_redemptions SET status='voided',voided_at=now() WHERE vtu_transaction_id=purchase.id AND status='applied';
  RETURN jsonb_build_object('ok',true,'already',false,'refund_tx_id',refund.id);
END $$;
REVOKE ALL ON FUNCTION public.refund_bill_purchase(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_bill_purchase(uuid,text) TO service_role;

INSERT INTO public.bill_pricing(service,network,label,preset_amount_kobo,discount_percent,min_amount_kobo,max_amount_kobo,sort_order)
SELECT 'airtime', n.network, '₦' || a.amount::text || ' Airtime', a.amount*100, 0, 5000, 5000000, a.ord
FROM (VALUES ('mtn'),('airtel'),('glo'),('9mobile')) AS n(network)
CROSS JOIN (VALUES (50,1),(100,2),(200,3),(500,4),(1000,5),(2000,6),(5000,7)) AS a(amount,ord);

NOTIFY pgrst, 'reload schema';