
-- 1. Transfer admin to kuexpressng@gmail.com if that user exists
DO $$
DECLARE
  kx_user_id uuid;
  official_vendor_id uuid;
BEGIN
  SELECT id INTO kx_user_id FROM auth.users WHERE lower(email) = 'kuexpressng@gmail.com' LIMIT 1;
  IF kx_user_id IS NOT NULL THEN
    -- Ensure the user has a wallet + profile (safety in case trigger didn't run)
    INSERT INTO public.wallets (user_id) VALUES (kx_user_id) ON CONFLICT (user_id) DO NOTHING;
    INSERT INTO public.profiles (id, full_name) VALUES (kx_user_id, 'KuExpress Admin') ON CONFLICT (id) DO NOTHING;

    -- Grant admin to KuExpress account
    INSERT INTO public.user_roles (user_id, role) VALUES (kx_user_id, 'admin')
      ON CONFLICT (user_id, role) DO NOTHING;

    -- Remove admin role from every other account
    DELETE FROM public.user_roles WHERE role = 'admin' AND user_id <> kx_user_id;

    -- Transfer KuExpress Official vendor ownership
    SELECT id INTO official_vendor_id FROM public.vendors WHERE slug = 'kuexpress-official' LIMIT 1;
    IF official_vendor_id IS NOT NULL THEN
      UPDATE public.vendors SET owner_id = kx_user_id WHERE id = official_vendor_id;
    END IF;
  END IF;
END $$;

-- 2. Audit logs table
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  actor_id uuid,
  actor_label text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  summary text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON public.audit_logs (entity_type, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_action_idx ON public.audit_logs (action, created_at DESC);

GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read audit logs" ON public.audit_logs;
CREATE POLICY "Admins read audit logs" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "No client writes to audit logs" ON public.audit_logs;
CREATE POLICY "No client writes to audit logs" ON public.audit_logs
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (false) WITH CHECK (false);

-- 3. Generic audit trigger function
CREATE OR REPLACE FUNCTION public.log_audit_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid;
  actor_name text;
  ent_id text;
  summary text;
  action_name text;
BEGIN
  BEGIN actor := auth.uid(); EXCEPTION WHEN OTHERS THEN actor := NULL; END;

  IF TG_OP = 'DELETE' THEN
    ent_id := (row_to_json(OLD)->>'id');
  ELSE
    ent_id := (row_to_json(NEW)->>'id');
  END IF;

  IF actor IS NOT NULL THEN
    SELECT full_name INTO actor_name FROM public.profiles WHERE id = actor;
  END IF;

  action_name := lower(TG_OP);

  IF TG_TABLE_NAME = 'products' THEN
    IF TG_OP = 'INSERT' THEN
      summary := 'Created product: ' || NEW.name;
    ELSIF TG_OP = 'UPDATE' THEN
      IF OLD.is_active IS DISTINCT FROM NEW.is_active THEN
        summary := 'Toggled product ' || NEW.name || ' to ' || CASE WHEN NEW.is_active THEN 'active' ELSE 'inactive' END;
        action_name := 'toggle';
      ELSE
        summary := 'Updated product: ' || NEW.name;
      END IF;
    ELSE
      summary := 'Deleted product: ' || OLD.name;
    END IF;
    INSERT INTO public.audit_logs (actor_id, actor_label, action, entity_type, entity_id, summary, details)
    VALUES (actor, COALESCE(actor_name, 'system'), action_name, 'product', ent_id, summary,
      jsonb_build_object(
        'name', COALESCE(NEW.name, OLD.name),
        'price_kobo', COALESCE(NEW.price_kobo, OLD.price_kobo),
        'stock', COALESCE(NEW.stock, OLD.stock),
        'is_active', COALESCE(NEW.is_active, OLD.is_active)
      ));
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_TABLE_NAME = 'wallet_transactions' AND TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_logs (actor_id, actor_label, action, entity_type, entity_id, summary, details)
    VALUES (NEW.user_id, COALESCE(actor_name, 'system'),
      NEW.type::text, 'wallet_transaction', NEW.id::text,
      NEW.type::text || ' ₦' || (NEW.amount_kobo/100)::text || ' — ' || NEW.title,
      jsonb_build_object('category', NEW.category, 'amount_kobo', NEW.amount_kobo, 'balance_after_kobo', NEW.balance_after_kobo, 'user_id', NEW.user_id));
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'orders' THEN
    IF TG_OP = 'INSERT' THEN
      summary := 'New order ' || NEW.order_code || ' (₦' || (NEW.total_kobo/100)::text || ')';
      INSERT INTO public.audit_logs (actor_id, actor_label, action, entity_type, entity_id, summary, details)
      VALUES (NEW.user_id, COALESCE(actor_name, 'buyer'), 'insert', 'order', NEW.id::text, summary,
        jsonb_build_object('order_code', NEW.order_code, 'total_kobo', NEW.total_kobo, 'status', NEW.status));
    ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
      summary := 'Order ' || NEW.order_code || ' status: ' || OLD.status || ' → ' || NEW.status;
      INSERT INTO public.audit_logs (actor_id, actor_label, action, entity_type, entity_id, summary, details)
      VALUES (actor, COALESCE(actor_name, 'system'), 'status_change', 'order', NEW.id::text, summary,
        jsonb_build_object('from', OLD.status, 'to', NEW.status, 'order_code', NEW.order_code));
    END IF;
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_TABLE_NAME = 'paystack_transactions' AND TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.audit_logs (actor_id, actor_label, action, entity_type, entity_id, summary, details)
    VALUES (NEW.user_id, COALESCE(actor_name, 'system'), 'status_change', 'paystack_transaction', NEW.reference,
      'Paystack ' || NEW.reference || ' → ' || NEW.status,
      jsonb_build_object('from', OLD.status, 'to', NEW.status, 'amount_kobo', NEW.amount_kobo));
    RETURN NEW;
  END IF;

  RETURN COALESCE(NEW, OLD);
END $$;

REVOKE ALL ON FUNCTION public.log_audit_event() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_audit_products ON public.products;
CREATE TRIGGER trg_audit_products
  AFTER INSERT OR UPDATE OR DELETE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

DROP TRIGGER IF EXISTS trg_audit_wallet_tx ON public.wallet_transactions;
CREATE TRIGGER trg_audit_wallet_tx
  AFTER INSERT ON public.wallet_transactions
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

DROP TRIGGER IF EXISTS trg_audit_orders ON public.orders;
CREATE TRIGGER trg_audit_orders
  AFTER INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

DROP TRIGGER IF EXISTS trg_audit_paystack ON public.paystack_transactions;
CREATE TRIGGER trg_audit_paystack
  AFTER UPDATE ON public.paystack_transactions
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

-- 4. Storage: admins can manage anything in product-images
DROP POLICY IF EXISTS "Admins upload product-images" ON storage.objects;
CREATE POLICY "Admins upload product-images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-images' AND public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins update product-images" ON storage.objects;
CREATE POLICY "Admins update product-images" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'product-images' AND public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins delete product-images" ON storage.objects;
CREATE POLICY "Admins delete product-images" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'product-images' AND public.has_role(auth.uid(), 'admin'));
