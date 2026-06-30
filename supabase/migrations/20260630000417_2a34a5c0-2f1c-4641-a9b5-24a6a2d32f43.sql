
-- Wallet to wallet transfer function
CREATE OR REPLACE FUNCTION public.wallet_transfer(
  _sender_id uuid,
  _recipient_code text,
  _amount_kobo bigint,
  _note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recipient_wallet public.wallets;
  sender_profile public.profiles;
  recipient_profile public.profiles;
  debit_tx public.wallet_transactions;
  credit_tx public.wallet_transactions;
  clean_code text;
BEGIN
  IF _amount_kobo < 10000 THEN RAISE EXCEPTION 'Minimum transfer is ₦100'; END IF;
  clean_code := upper(trim(_recipient_code));

  SELECT * INTO recipient_wallet FROM public.wallets WHERE upper(wallet_code) = clean_code;
  IF NOT FOUND THEN RAISE EXCEPTION 'Recipient wallet not found'; END IF;
  IF recipient_wallet.user_id = _sender_id THEN RAISE EXCEPTION 'Cannot transfer to your own wallet'; END IF;

  SELECT * INTO sender_profile FROM public.profiles WHERE id = _sender_id;
  SELECT * INTO recipient_profile FROM public.profiles WHERE id = recipient_wallet.user_id;

  -- Debit sender
  SELECT * INTO debit_tx FROM public.wallet_transact(
    _sender_id, 'debit'::tx_type, 'transfer'::tx_category,
    _amount_kobo,
    'Transfer to ' || COALESCE(recipient_profile.full_name, recipient_wallet.wallet_code),
    COALESCE(_note, 'Wallet transfer'),
    jsonb_build_object('recipient_user_id', recipient_wallet.user_id, 'recipient_code', recipient_wallet.wallet_code)
  );

  -- Credit recipient
  SELECT * INTO credit_tx FROM public.wallet_transact(
    recipient_wallet.user_id, 'credit'::tx_type, 'transfer'::tx_category,
    _amount_kobo,
    'Transfer from ' || COALESCE(sender_profile.full_name, 'KuExpress user'),
    COALESCE(_note, 'Wallet transfer'),
    jsonb_build_object('sender_user_id', _sender_id, 'debit_tx_id', debit_tx.id)
  );

  RETURN jsonb_build_object('ok', true, 'debit_tx_id', debit_tx.id, 'credit_tx_id', credit_tx.id, 'recipient_name', recipient_profile.full_name);
END $$;

GRANT EXECUTE ON FUNCTION public.wallet_transfer(uuid, text, bigint, text) TO authenticated, service_role;
