-- Produtos e variações sincronizáveis

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS purchase_total numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS freight_total numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS packaging_total numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS purchased_quantity integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

ALTER TABLE public.products ALTER COLUMN unit_cost TYPE numeric(12,4);
ALTER TABLE public.product_variants ALTER COLUMN unit_cost TYPE numeric(12,4);
ALTER TABLE public.sale_items ALTER COLUMN unit_cost TYPE numeric(12,4);

ALTER TABLE public.product_variants
  ADD CONSTRAINT chk_variants_stock_nonnegative CHECK (stock_quantity >= 0);

DROP INDEX IF EXISTS public.idx_variants_tenant_sku_unique;
CREATE UNIQUE INDEX idx_variants_tenant_sku_lower
  ON public.product_variants (tenant_id, lower(sku))
  WHERE sku IS NOT NULL AND sku <> '';

DROP POLICY IF EXISTS products_all ON public.products;
DROP POLICY IF EXISTS product_variants_all ON public.product_variants;

CREATE POLICY products_select ON public.products
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY products_write ON public.products
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

CREATE POLICY product_variants_select ON public.product_variants
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY product_variants_write ON public.product_variants
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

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
      (SELECT f.id FROM public.suppliers f
        WHERE f.tenant_id = p_tenant_id AND f.id = NULLIF(v_item->>'fornecedorId', '')::uuid),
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
