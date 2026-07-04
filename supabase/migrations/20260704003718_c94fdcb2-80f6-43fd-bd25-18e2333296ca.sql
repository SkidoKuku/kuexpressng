
CREATE POLICY "Public read banners" ON storage.objects FOR SELECT
  USING (bucket_id = 'banners');
CREATE POLICY "Admins upload banners" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'banners' AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update banners" ON storage.objects FOR UPDATE
  USING (bucket_id = 'banners' AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete banners" ON storage.objects FOR DELETE
  USING (bucket_id = 'banners' AND public.has_role(auth.uid(), 'admin'));
