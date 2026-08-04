CREATE TABLE public.vtu_transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'clubkonnect',
  service text NOT NULL,
  network text,
  amount_kobo bigint NOT NULL,
  recipient text NOT NULL,
  reference text NOT NULL,
  provider_reference text,
  status text NOT NULL DEFAULT 'pending',
  request_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  response_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_message text,
  wallet_tx_id uuid REFERENCES public.wallet_transactions(id),
  refund_tx_id uuid REFERENCES public.wallet_transactions(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX vtu_transactions_reference_key ON public.vtu_transactions (reference);
CREATE INDEX vtu_transactions_user_created_idx ON public.vtu_transactions (user_id, created_at DESC);
CREATE INDEX vtu_transactions_status_idx ON public.vtu_transactions (status);

GRANT SELECT ON public.vtu_transactions TO authenticated;
GRANT ALL ON public.vtu_transactions TO service_role;

ALTER TABLE public.vtu_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own vtu transactions"
  ON public.vtu_transactions FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Admins view all vtu transactions"
  ON public.vtu_transactions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER vtu_transactions_set_updated_at
  BEFORE UPDATE ON public.vtu_transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();