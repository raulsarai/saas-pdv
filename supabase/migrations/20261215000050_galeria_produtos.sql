-- Galeria de imagens por produto (carrossel do catálogo)
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS gallery jsonb NOT NULL DEFAULT '[]'::jsonb
  CHECK (jsonb_typeof(gallery) = 'array' AND jsonb_array_length(gallery) <= 10);

CREATE OR REPLACE FUNCTION public.set_product_galleries(
  p_tenant_id uuid,
  p_items jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada para alterar produtos';
  END IF;

  UPDATE public.products p
  SET gallery = COALESCE(x.gallery, '[]'::jsonb)
  FROM jsonb_to_recordset(p_items) AS x(id uuid, gallery jsonb)
  WHERE p.id = x.id
    AND p.tenant_id = p_tenant_id
    AND p.gallery IS DISTINCT FROM COALESCE(x.gallery, '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.set_product_galleries(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_product_galleries(uuid, jsonb) TO authenticated;
