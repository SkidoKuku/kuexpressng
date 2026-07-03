
-- ============ Product variants + extra images ============
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS colors text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS sizes  text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS product_type text,
  ADD COLUMN IF NOT EXISTS images text[] NOT NULL DEFAULT '{}';

-- ============ Bank accounts (seller withdrawal destination) ============
CREATE TABLE IF NOT EXISTS public.bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bank_code text NOT NULL,
  bank_name text NOT NULL,
  account_number text NOT NULL,
  account_name text NOT NULL,
  paystack_recipient_code text,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, bank_code, account_number)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.bank_accounts TO authenticated;
GRANT ALL ON public.bank_accounts TO service_role;
ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own bank accounts" ON public.bank_accounts
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users manage own bank accounts" ON public.bank_accounts
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER trg_bank_accounts_updated BEFORE UPDATE ON public.bank_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ Withdrawals ============
CREATE TABLE IF NOT EXISTS public.withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bank_account_id uuid NOT NULL REFERENCES public.bank_accounts(id),
  amount_kobo bigint NOT NULL CHECK (amount_kobo > 0),
  status text NOT NULL DEFAULT 'pending',
  wallet_tx_id uuid REFERENCES public.wallet_transactions(id),
  paystack_transfer_code text,
  paystack_reference text,
  failure_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.withdrawals TO authenticated;
GRANT ALL ON public.withdrawals TO service_role;
ALTER TABLE public.withdrawals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own withdrawals" ON public.withdrawals
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Deny direct writes" ON public.withdrawals
  AS RESTRICTIVE FOR ALL TO authenticated USING (false) WITH CHECK (false);

CREATE TRIGGER trg_withdrawals_updated BEFORE UPDATE ON public.withdrawals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ Referral bonus tracking ============
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS referral_bonus_paid_at timestamptz;

CREATE OR REPLACE FUNCTION public.maybe_pay_referral_bonus()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  referrer uuid;
  bonus_kobo bigint := 50000;              -- ₦500 bonus
  min_purchase_kobo bigint := 500000;       -- ₦5,000 threshold
  has_funding boolean;
BEGIN
  IF NEW.status <> 'paid' AND OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;

  IF NEW.total_kobo < min_purchase_kobo THEN RETURN NEW; END IF;

  SELECT p.referred_by, p.referral_bonus_paid_at IS NULL
    INTO referrer, has_funding
    FROM public.profiles p WHERE p.id = NEW.user_id;

  IF referrer IS NULL OR NOT has_funding THEN RETURN NEW; END IF;

  -- Confirm referred user has funded their wallet at least once
  IF NOT EXISTS (
    SELECT 1 FROM public.wallet_transactions
    WHERE user_id = NEW.user_id AND type = 'credit' AND category = 'funding'
  ) THEN RETURN NEW; END IF;

  -- Credit referrer bonus
  PERFORM public.wallet_transact(
    referrer, 'credit'::tx_type, 'referral'::tx_category,
    bonus_kobo,
    'Referral bonus',
    'Bonus for referring a user who deposited and made a qualifying purchase',
    jsonb_build_object('referred_user_id', NEW.user_id, 'order_id', NEW.id)
  );

  UPDATE public.profiles SET referral_bonus_paid_at = now() WHERE id = NEW.user_id;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.maybe_pay_referral_bonus() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_referral_bonus ON public.orders;
CREATE TRIGGER trg_referral_bonus
  AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.maybe_pay_referral_bonus();

-- ============ Ensure product-images bucket has SELECT for authenticated (signed URLs anyway) ============
-- (No-op if policy exists.)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='product-images public read') THEN
    CREATE POLICY "product-images public read" ON storage.objects
      FOR SELECT TO anon, authenticated
      USING (bucket_id = 'product-images');
  END IF;
END $$;
