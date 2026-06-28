-- Add 'betting' to tx_category enum (safe / idempotent)
ALTER TYPE public.tx_category ADD VALUE IF NOT EXISTS 'betting';

-- Paystack funding intents / webhook ledger
CREATE TABLE IF NOT EXISTS public.paystack_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reference TEXT NOT NULL UNIQUE,
  amount_kobo BIGINT NOT NULL CHECK (amount_kobo > 0),
  status TEXT NOT NULL DEFAULT 'pending', -- pending | success | failed | abandoned
  channel TEXT,
  paystack_id BIGINT,
  wallet_tx_id UUID REFERENCES public.wallet_transactions(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS paystack_tx_user_idx ON public.paystack_transactions(user_id, created_at DESC);

GRANT SELECT ON public.paystack_transactions TO authenticated;
GRANT ALL ON public.paystack_transactions TO service_role;

ALTER TABLE public.paystack_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own paystack tx"
  ON public.paystack_transactions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE TRIGGER paystack_tx_set_updated_at
  BEFORE UPDATE ON public.paystack_transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();