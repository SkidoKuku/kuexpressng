
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  ref_code text;
  ref_owner uuid;
BEGIN
  ref_code := upper(NULLIF(trim(NEW.raw_user_meta_data->>'referral_code'), ''));
  IF ref_code IS NOT NULL THEN
    SELECT id INTO ref_owner FROM public.profiles WHERE upper(referral_code) = ref_code LIMIT 1;
  END IF;

  INSERT INTO public.profiles (id, full_name, phone, referred_by)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email,'@',1)), NEW.raw_user_meta_data->>'phone', ref_owner);
  INSERT INTO public.wallets (user_id) VALUES (NEW.id);
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');
  RETURN NEW;
END $$;
