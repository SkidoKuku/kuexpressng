ALTER TABLE public.bill_pricing REPLICA IDENTITY FULL;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.bill_pricing;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;