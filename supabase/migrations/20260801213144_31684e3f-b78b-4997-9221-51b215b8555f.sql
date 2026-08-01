CREATE TABLE public.site_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.site_settings TO anon;
GRANT SELECT ON public.site_settings TO authenticated;
GRANT ALL ON public.site_settings TO service_role;

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read site settings"
  ON public.site_settings FOR SELECT
  USING (true);

CREATE POLICY "Admins can insert site settings"
  ON public.site_settings FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update site settings"
  ON public.site_settings FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete site settings"
  ON public.site_settings FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER site_settings_set_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.site_settings (key, value) VALUES
  ('branding', '{"logo_url": null}'::jsonb),
  ('homepage', '{"hero_banner_url": null, "hero_banner_link": null}'::jsonb),
  ('contact', '{"business_name": "KuExpress", "support_email": "", "phone": "", "address": ""}'::jsonb),
  ('social', '{"facebook": "", "instagram": "", "x": "", "tiktok": "", "linkedin": "", "youtube": "", "whatsapp": ""}'::jsonb),
  ('general', '{"website_name": "KuExpress", "website_description": "Nigeria''s premium super app for shopping, bills and services.", "copyright_text": "", "footer_text": "", "default_currency": "NGN", "maintenance_mode": false}'::jsonb)
ON CONFLICT (key) DO NOTHING;