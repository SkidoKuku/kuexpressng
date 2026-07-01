ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS is_official boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false;

INSERT INTO public.user_roles (user_id, role)
VALUES ('4811ca33-de40-47fb-87cb-bf33a4b117d4', 'admin')
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO public.vendors (owner_id, name, slug, emoji, rating, is_active, is_official, is_verified)
VALUES ('4811ca33-de40-47fb-87cb-bf33a4b117d4', 'KuExpress Official', 'kuexpress-official', '🛡️', 5.0, true, true, true)
ON CONFLICT (slug) DO UPDATE SET is_official = true, is_verified = true, is_active = true, owner_id = EXCLUDED.owner_id;