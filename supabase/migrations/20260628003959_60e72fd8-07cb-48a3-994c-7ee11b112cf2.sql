-- Public read for product images
CREATE POLICY "Public read product-images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

-- Vendor owners can write to a folder = their vendor id
CREATE POLICY "Vendor owners upload product-images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id::text = (storage.foldername(name))[1]
        AND v.owner_id = auth.uid()
    )
  );

CREATE POLICY "Vendor owners update product-images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'product-images'
    AND EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id::text = (storage.foldername(name))[1]
        AND v.owner_id = auth.uid()
    )
  );

CREATE POLICY "Vendor owners delete product-images"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'product-images'
    AND EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id::text = (storage.foldername(name))[1]
        AND v.owner_id = auth.uid()
    )
  );