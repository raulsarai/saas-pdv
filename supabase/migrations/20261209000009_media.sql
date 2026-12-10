-- Imagens em Storage: bucket público "media" com escrita restrita à própria loja

INSERT INTO storage.buckets (id, name, public)
VALUES ('media', 'media', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS media_select ON storage.objects;
DROP POLICY IF EXISTS media_insert ON storage.objects;
DROP POLICY IF EXISTS media_update ON storage.objects;
DROP POLICY IF EXISTS media_delete ON storage.objects;

CREATE POLICY media_select ON storage.objects
  FOR SELECT USING (bucket_id = 'media');

CREATE POLICY media_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'media'
    AND public.is_tenant_admin(((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY media_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'media'
    AND public.is_tenant_admin(((storage.foldername(name))[1])::uuid)
  )
  WITH CHECK (
    bucket_id = 'media'
    AND public.is_tenant_admin(((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY media_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'media'
    AND public.is_tenant_admin(((storage.foldername(name))[1])::uuid)
  );
