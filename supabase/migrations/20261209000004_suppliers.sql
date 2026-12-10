-- Fornecedores sincronizáveis: ordem, unicidade por loja e escrita restrita a owner/manager

ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_tenant_code
  ON public.suppliers (tenant_id, lower(sku_code))
  WHERE sku_code IS NOT NULL AND sku_code <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_tenant_document
  ON public.suppliers (tenant_id, regexp_replace(document, '\D', '', 'g'))
  WHERE document IS NOT NULL AND document <> '';

DROP POLICY IF EXISTS suppliers_all ON public.suppliers;

CREATE POLICY suppliers_select ON public.suppliers
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY suppliers_write ON public.suppliers
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

CREATE OR REPLACE FUNCTION public.replace_suppliers(
  p_tenant_id uuid,
  p_suppliers jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item jsonb;
  v_i integer := 0;
  v_ids uuid[];
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada para alterar fornecedores';
  END IF;

  v_ids := ARRAY(SELECT (e->>'id')::uuid FROM jsonb_array_elements(p_suppliers) e);

  IF EXISTS (
    SELECT 1 FROM public.suppliers s
    WHERE s.tenant_id <> p_tenant_id AND s.id = ANY (v_ids)
  ) THEN
    RAISE EXCEPTION 'Identificador pertence a outra loja';
  END IF;

  DELETE FROM public.suppliers
  WHERE tenant_id = p_tenant_id AND id <> ALL (v_ids);

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_suppliers)
  LOOP
    INSERT INTO public.suppliers (
      id, tenant_id, name, sku_code, document, phone, email, contact_name,
      logo_url, zip_code, street, street_number, neighborhood, city, state,
      notes, sort_order
    ) VALUES (
      (v_item->>'id')::uuid,
      p_tenant_id,
      v_item->>'nome',
      NULLIF(v_item->>'codigo', ''),
      NULLIF(v_item->>'documento', ''),
      NULLIF(v_item->>'telefone', ''),
      NULLIF(v_item->>'email', ''),
      NULLIF(v_item->>'contato', ''),
      NULLIF(v_item->>'imagem', ''),
      NULLIF(v_item->>'cep', ''),
      NULLIF(v_item->>'rua', ''),
      NULLIF(v_item->>'numero', ''),
      NULLIF(v_item->>'bairro', ''),
      NULLIF(v_item->>'cidade', ''),
      NULLIF(v_item->>'uf', ''),
      NULLIF(v_item->>'observacoes', ''),
      v_i
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      sku_code = EXCLUDED.sku_code,
      document = EXCLUDED.document,
      phone = EXCLUDED.phone,
      email = EXCLUDED.email,
      contact_name = EXCLUDED.contact_name,
      logo_url = EXCLUDED.logo_url,
      zip_code = EXCLUDED.zip_code,
      street = EXCLUDED.street,
      street_number = EXCLUDED.street_number,
      neighborhood = EXCLUDED.neighborhood,
      city = EXCLUDED.city,
      state = EXCLUDED.state,
      notes = EXCLUDED.notes,
      sort_order = EXCLUDED.sort_order;

    v_i := v_i + 1;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_suppliers(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_suppliers(uuid, jsonb) TO authenticated;
