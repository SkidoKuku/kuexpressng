ALTER TABLE public.paystack_transactions
  ADD COLUMN IF NOT EXISTS currency TEXT,
  ADD COLUMN IF NOT EXISTS gateway_response TEXT,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS credited_via TEXT;

CREATE OR REPLACE FUNCTION public.paystack_credit_wallet(
  _reference TEXT,
  _paid_amount_kobo BIGINT,
  _currency TEXT,
  _channel TEXT,
  _paystack_id BIGINT,
  _gateway_response TEXT,
  _source TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  intent public.paystack_transactions;
  tx public.wallet_transactions;
BEGIN
  -- Row lock serializes the callback, the webhook and any manual recovery so
  -- that only one of them can ever credit this reference.
  SELECT * INTO intent FROM public.paystack_transactions
    WHERE reference = _reference FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unknown_reference');
  END IF;

  IF intent.status = 'success' THEN
    RETURN jsonb_build_object(
      'ok', true, 'already', true,
      'user_id', intent.user_id,
      'amount_kobo', intent.amount_kobo,
      'wallet_tx_id', intent.wallet_tx_id
    );
  END IF;

  IF _paid_amount_kobo IS DISTINCT FROM intent.amount_kobo THEN
    UPDATE public.paystack_transactions SET
      status = 'rejected',
      gateway_response = _gateway_response,
      currency = _currency,
      channel = COALESCE(_channel, channel),
      paystack_id = COALESCE(_paystack_id, paystack_id),
      verified_at = now(),
      updated_at = now(),
      metadata = metadata || jsonb_build_object(
        'reason', 'amount_mismatch',
        'expected_amount_kobo', intent.amount_kobo,
        'paid_amount_kobo', _paid_amount_kobo,
        'source', _source
      )
    WHERE id = intent.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'amount_mismatch');
  END IF;

  IF _currency IS NOT NULL AND upper(_currency) <> 'NGN' THEN
    UPDATE public.paystack_transactions SET
      status = 'rejected',
      gateway_response = _gateway_response,
      currency = _currency,
      verified_at = now(),
      updated_at = now(),
      metadata = metadata || jsonb_build_object('reason', 'currency_mismatch', 'source', _source)
    WHERE id = intent.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'currency_mismatch');
  END IF;

  SELECT * INTO tx FROM public.wallet_transact(
    intent.user_id,
    'credit'::tx_type,
    'funding'::tx_category,
    intent.amount_kobo,
    'Wallet funding (Paystack)',
    'Paystack ref ' || _reference,
    jsonb_build_object(
      'provider', 'paystack',
      'reference', _reference,
      'channel', _channel,
      'source', _source
    )
  );

  UPDATE public.paystack_transactions SET
    status = 'success',
    channel = COALESCE(_channel, channel),
    paystack_id = COALESCE(_paystack_id, paystack_id),
    wallet_tx_id = tx.id,
    currency = COALESCE(_currency, currency),
    gateway_response = _gateway_response,
    verified_at = now(),
    credited_via = _source,
    updated_at = now()
  WHERE id = intent.id;

  RETURN jsonb_build_object(
    'ok', true, 'already', false,
    'user_id', intent.user_id,
    'amount_kobo', intent.amount_kobo,
    'wallet_tx_id', tx.id
  );
END $$;

REVOKE ALL ON FUNCTION public.paystack_credit_wallet(TEXT, BIGINT, TEXT, TEXT, BIGINT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.paystack_credit_wallet(TEXT, BIGINT, TEXT, TEXT, BIGINT, TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.paystack_credit_wallet(TEXT, BIGINT, TEXT, TEXT, BIGINT, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.paystack_credit_wallet(TEXT, BIGINT, TEXT, TEXT, BIGINT, TEXT, TEXT) TO service_role;