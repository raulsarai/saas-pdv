-- Catálogo sincronizável: ordem, atributos por loja e escrita restrita a owner/manager

ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
ALTER TABLE public.subcategories ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

DROP TABLE IF EXISTS public.attribute_options;
DROP TABLE IF EXISTS public.attributes;

CREATE TABLE public.attributes (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id text NOT NULL,
  name text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE public.attribute_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  attribute_id text NOT NULL,
  value text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, attribute_id)
    REFERENCES public.attributes (tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_attribute_options_attr ON public.attribute_options (tenant_id, attribute_id);

ALTER TABLE public.attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attribute_options ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS categories_all ON public.categories;
DROP POLICY IF EXISTS subcategories_all ON public.subcategories;

CREATE POLICY categories_select ON public.categories
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY categories_write ON public.categories
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

CREATE POLICY subcategories_select ON public.subcategories
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY subcategories_write ON public.subcategories
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

CREATE POLICY attributes_select ON public.attributes
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY attributes_write ON public.attributes
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

CREATE POLICY attribute_options_select ON public.attribute_options
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY attribute_options_write ON public.attribute_options
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

CREATE OR REPLACE FUNCTION public.replace_catalog(
  p_tenant_id uuid,
  p_categories jsonb,
  p_attributes jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cat jsonb;
  v_sub jsonb;
  v_attr jsonb;
  v_opt text;
  v_i integer;
  v_j integer;
  v_cat_ids uuid[] := '{}';
  v_sub_ids uuid[] := '{}';
  v_attr_ids text[] := '{}';
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada para alterar o catálogo';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.categories c
    WHERE c.tenant_id <> p_tenant_id
      AND c.id IN (SELECT (e->>'id')::uuid FROM jsonb_array_elements(p_categories) e)
  ) OR EXISTS (
    SELECT 1 FROM public.subcategories s
    WHERE s.tenant_id <> p_tenant_id
      AND s.id IN (
        SELECT (sub->>'id')::uuid
        FROM jsonb_array_elements(p_categories) e,
             jsonb_array_elements(COALESCE(e->'subcategorias', '[]'::jsonb)) sub
      )
  ) THEN
    RAISE EXCEPTION 'Identificador pertence a outra loja';
  END IF;

  v_i := 0;
  FOR v_cat IN SELECT * FROM jsonb_array_elements(p_categories)
  LOOP
    INSERT INTO public.categories (id, tenant_id, name, image_url, sort_order)
    VALUES (
      (v_cat->>'id')::uuid,
      p_tenant_id,
      v_cat->>'nome',
      NULLIF(v_cat->>'imagem', ''),
      v_i
    )
    ON CONFLICT (id) DO UPDATE
      SET name = EXCLUDED.name,
          image_url = EXCLUDED.image_url,
          sort_order = EXCLUDED.sort_order;

    v_cat_ids := v_cat_ids || (v_cat->>'id')::uuid;

    v_j := 0;
    FOR v_sub IN SELECT * FROM jsonb_array_elements(COALESCE(v_cat->'subcategorias', '[]'::jsonb))
    LOOP
      INSERT INTO public.subcategories (id, tenant_id, category_id, name, image_url, sort_order)
      VALUES (
        (v_sub->>'id')::uuid,
        p_tenant_id,
        (v_cat->>'id')::uuid,
        v_sub->>'nome',
        NULLIF(v_sub->>'imagem', ''),
        v_j
      )
      ON CONFLICT (id) DO UPDATE
        SET category_id = EXCLUDED.category_id,
            name = EXCLUDED.name,
            image_url = EXCLUDED.image_url,
            sort_order = EXCLUDED.sort_order;

      v_sub_ids := v_sub_ids || (v_sub->>'id')::uuid;
      v_j := v_j + 1;
    END LOOP;

    v_i := v_i + 1;
  END LOOP;

  DELETE FROM public.subcategories
  WHERE tenant_id = p_tenant_id AND id <> ALL (v_sub_ids);

  DELETE FROM public.categories
  WHERE tenant_id = p_tenant_id AND id <> ALL (v_cat_ids);

  DELETE FROM public.attribute_options WHERE tenant_id = p_tenant_id;

  v_i := 0;
  FOR v_attr IN SELECT * FROM jsonb_array_elements(p_attributes)
  LOOP
    INSERT INTO public.attributes (tenant_id, id, name, is_default, sort_order)
    VALUES (
      p_tenant_id,
      v_attr->>'id',
      v_attr->>'nome',
      COALESCE((v_attr->>'padrao')::boolean, false),
      v_i
    )
    ON CONFLICT (tenant_id, id) DO UPDATE
      SET name = EXCLUDED.name,
          is_default = EXCLUDED.is_default,
          sort_order = EXCLUDED.sort_order;

    v_attr_ids := v_attr_ids || (v_attr->>'id');

    v_j := 0;
    FOR v_opt IN SELECT jsonb_array_elements_text(COALESCE(v_attr->'opcoes', '[]'::jsonb))
    LOOP
      INSERT INTO public.attribute_options (tenant_id, attribute_id, value, sort_order)
      VALUES (p_tenant_id, v_attr->>'id', v_opt, v_j);
      v_j := v_j + 1;
    END LOOP;

    v_i := v_i + 1;
  END LOOP;

  DELETE FROM public.attributes
  WHERE tenant_id = p_tenant_id AND id <> ALL (v_attr_ids);
END;
$$;

REVOKE ALL ON FUNCTION public.replace_catalog(uuid, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_catalog(uuid, jsonb, jsonb) TO authenticated;
