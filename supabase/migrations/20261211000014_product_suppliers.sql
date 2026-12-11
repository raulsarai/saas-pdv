-- Fornecedores múltiplos por produto

CREATE TABLE IF NOT EXISTS public.product_suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  is_primary boolean NOT NULL DEFAULT false,
  supplier_sku text NOT NULL DEFAULT '',
  last_cost numeric(12,4),
  lead_time_days integer,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_product_suppliers UNIQUE (product_id, supplier_id),
  CONSTRAINT chk_product_suppliers_cost CHECK (last_cost IS NULL OR last_cost >= 0),
  CONSTRAINT chk_product_suppliers_lead CHECK (lead_time_days IS NULL OR lead_time_days >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_suppliers_one_primary
  ON public.product_suppliers (product_id) WHERE is_primary;

CREATE INDEX IF NOT EXISTS idx_product_suppliers_tenant
  ON public.product_suppliers (tenant_id);

CREATE INDEX IF NOT EXISTS idx_product_suppliers_supplier
  ON public.product_suppliers (supplier_id);

ALTER TABLE public.product_suppliers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS product_suppliers_select ON public.product_suppliers;
DROP POLICY IF EXISTS product_suppliers_write ON public.product_suppliers;

CREATE POLICY product_suppliers_select ON public.product_suppliers
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY product_suppliers_write ON public.product_suppliers
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

-- Produtos existentes: o fornecedor atual vira o principal
INSERT INTO public.product_suppliers (tenant_id, product_id, supplier_id, is_primary, sort_order)
SELECT p.tenant_id, p.id, p.supplier_id, true, 0
FROM public.products p
WHERE p.supplier_id IS NOT NULL
ON CONFLICT (product_id, supplier_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.replace_products(
  p_tenant_id uuid,
  p_products jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item jsonb;
  v_var jsonb;
  v_sup jsonb;
  v_primary uuid;
  v_i integer := 0;
  v_j integer;
  v_product_ids uuid[];
  v_variant_ids uuid[];
  v_qty integer;
  v_unit numeric;
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada para alterar produtos';
  END IF;

  v_product_ids := ARRAY(
    SELECT (e->>'id')::uuid FROM jsonb_array_elements(p_products) e
  );

  v_variant_ids := ARRAY(
    SELECT (v->>'id')::uuid
    FROM jsonb_array_elements(p_products) e,
         jsonb_array_elements(COALESCE(e->'variacoes', '[]'::jsonb)) v
  );

  IF EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.tenant_id <> p_tenant_id AND p.id = ANY (v_product_ids)
  ) OR EXISTS (
    SELECT 1 FROM public.product_variants pv
    WHERE pv.tenant_id <> p_tenant_id AND pv.id = ANY (v_variant_ids)
  ) THEN
    RAISE EXCEPTION 'Identificador pertence a outra loja';
  END IF;

  DELETE FROM public.product_variants
  WHERE tenant_id = p_tenant_id AND id <> ALL (v_variant_ids);

  DELETE FROM public.products
  WHERE tenant_id = p_tenant_id AND id <> ALL (v_product_ids);

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_products)
  LOOP
    SELECT COALESCE(SUM((x->>'quantidade')::integer), 0)
    INTO v_qty
    FROM jsonb_array_elements(COALESCE(v_item->'variacoes', '[]'::jsonb)) x;

    v_unit := CASE
      WHEN v_qty > 0 THEN ROUND(
        ((v_item->>'valorTotalCompra')::numeric
          + (v_item->>'freteTotal')::numeric
          + (v_item->>'embalagemTotal')::numeric) / v_qty, 4)
      ELSE 0
    END;

    v_sup := COALESCE(
      v_item->'fornecedores',
      CASE
        WHEN NULLIF(v_item->>'fornecedorId', '') IS NOT NULL THEN
          jsonb_build_array(jsonb_build_object(
            'fornecedorId', v_item->>'fornecedorId',
            'principal', true
          ))
        ELSE '[]'::jsonb
      END
    );

    v_primary := NULL;

    SELECT s.id
    INTO v_primary
    FROM jsonb_array_elements(v_sup) WITH ORDINALITY AS e(item, ord)
    JOIN public.suppliers s
      ON s.tenant_id = p_tenant_id
     AND s.id = NULLIF(e.item->>'fornecedorId', '')::uuid
    ORDER BY COALESCE((e.item->>'principal')::boolean, false) DESC, e.ord
    LIMIT 1;

    INSERT INTO public.products (
      id, tenant_id, category_id, subcategory_id, supplier_id, name, image_url,
      purchase_type, enabled_fields, purchase_total, freight_total, packaging_total,
      unit_cost, card_fee_pct, sales_tax_pct, fixed_cost_pct,
      retail_margin_pct, wholesale_margin_pct, retail_price, wholesale_price,
      sort_order, created_at
    ) VALUES (
      (v_item->>'id')::uuid,
      p_tenant_id,
      (SELECT c.id FROM public.categories c
        WHERE c.tenant_id = p_tenant_id AND c.id = NULLIF(v_item->>'categoriaId', '')::uuid),
      (SELECT s.id FROM public.subcategories s
        WHERE s.tenant_id = p_tenant_id AND s.id = NULLIF(v_item->>'subcategoriaId', '')::uuid),
      v_primary,
      v_item->>'nome',
      NULLIF(v_item->>'imagem', ''),
      v_item->>'tipoCompra',
      COALESCE(v_item->'camposAtivos', '{}'::jsonb),
      (v_item->>'valorTotalCompra')::numeric,
      (v_item->>'freteTotal')::numeric,
      (v_item->>'embalagemTotal')::numeric,
      v_unit,
      (v_item->>'taxaCartao')::numeric,
      (v_item->>'impostos')::numeric,
      (v_item->>'custoFixoRateado')::numeric,
      (v_item->>'margemVarejo')::numeric,
      (v_item->>'margemAtacado')::numeric,
      (v_item->>'precoVendaVarejo')::numeric,
      (v_item->>'precoVendaAtacado')::numeric,
      v_i,
      COALESCE(NULLIF(v_item->>'criadoEm', '')::timestamptz, now())
    )
    ON CONFLICT (id) DO UPDATE SET
      category_id = EXCLUDED.category_id,
      subcategory_id = EXCLUDED.subcategory_id,
      supplier_id = EXCLUDED.supplier_id,
      name = EXCLUDED.name,
      image_url = EXCLUDED.image_url,
      purchase_type = EXCLUDED.purchase_type,
      enabled_fields = EXCLUDED.enabled_fields,
      purchase_total = EXCLUDED.purchase_total,
      freight_total = EXCLUDED.freight_total,
      packaging_total = EXCLUDED.packaging_total,
      unit_cost = EXCLUDED.unit_cost,
      card_fee_pct = EXCLUDED.card_fee_pct,
      sales_tax_pct = EXCLUDED.sales_tax_pct,
      fixed_cost_pct = EXCLUDED.fixed_cost_pct,
      retail_margin_pct = EXCLUDED.retail_margin_pct,
      wholesale_margin_pct = EXCLUDED.wholesale_margin_pct,
      retail_price = EXCLUDED.retail_price,
      wholesale_price = EXCLUDED.wholesale_price,
      sort_order = EXCLUDED.sort_order;

    DELETE FROM public.product_suppliers
    WHERE tenant_id = p_tenant_id AND product_id = (v_item->>'id')::uuid;

    INSERT INTO public.product_suppliers (
      tenant_id, product_id, supplier_id, is_primary, supplier_sku,
      last_cost, lead_time_days, active, sort_order
    )
    SELECT
      p_tenant_id,
      (v_item->>'id')::uuid,
      s.id,
      COALESCE(s.id = v_primary, false),
      COALESCE(e.item->>'codigoFornecedor', ''),
      NULLIF(e.item->>'ultimoCusto', '')::numeric,
      NULLIF(e.item->>'prazoDias', '')::integer,
      COALESCE((e.item->>'ativo')::boolean, true),
      (e.ord - 1)::integer
    FROM jsonb_array_elements(v_sup) WITH ORDINALITY AS e(item, ord)
    JOIN public.suppliers s
      ON s.tenant_id = p_tenant_id
     AND s.id = NULLIF(e.item->>'fornecedorId', '')::uuid
    ON CONFLICT (product_id, supplier_id) DO NOTHING;

    v_j := 0;
    FOR v_var IN SELECT * FROM jsonb_array_elements(COALESCE(v_item->'variacoes', '[]'::jsonb))
    LOOP
      INSERT INTO public.product_variants (
        id, tenant_id, product_id, sku, attributes, stock_quantity,
        purchased_quantity, unit_cost, sort_order
      ) VALUES (
        (v_var->>'id')::uuid,
        p_tenant_id,
        (v_item->>'id')::uuid,
        NULLIF(v_var->>'sku', ''),
        COALESCE(v_var->'valores', '{}'::jsonb),
        (v_var->>'estoque')::integer,
        (v_var->>'quantidade')::integer,
        v_unit,
        v_j
      )
      ON CONFLICT (id) DO UPDATE SET
        product_id = EXCLUDED.product_id,
        sku = EXCLUDED.sku,
        attributes = EXCLUDED.attributes,
        stock_quantity = EXCLUDED.stock_quantity,
        purchased_quantity = EXCLUDED.purchased_quantity,
        unit_cost = EXCLUDED.unit_cost,
        sort_order = EXCLUDED.sort_order;

      v_j := v_j + 1;
    END LOOP;

    v_i := v_i + 1;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_products(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_products(uuid, jsonb) TO authenticated;
