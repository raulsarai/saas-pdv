-- Estoque controlado pelo servidor: salvar produto não sobrescreve mais o estoque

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
        purchased_quantity = EXCLUDED.purchased_quantity,
        unit_cost = EXCLUDED.unit_cost,
        sort_order = EXCLUDED.sort_order;

      v_j := v_j + 1;
    END LOOP;

    v_i := v_i + 1;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.adjust_stock(
  p_tenant_id uuid,
  p_items jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item jsonb;
  v_variant record;
  v_anterior integer;
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada para ajustar estoque';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    SELECT pv.stock_quantity, pv.sku, p.name
    INTO v_variant
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = (v_item->>'variant_id')::uuid
      AND pv.tenant_id = p_tenant_id
    FOR UPDATE OF pv;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Variação não encontrada';
    END IF;

    v_anterior := v_variant.stock_quantity;

    UPDATE public.product_variants
    SET stock_quantity = (v_item->>'stock')::integer
    WHERE id = (v_item->>'variant_id')::uuid;

    IF (v_item->>'stock')::integer <> v_anterior THEN
      INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
      VALUES (
        p_tenant_id, auth.uid(), 'stock.adjust', 'product_variant',
        (v_item->>'variant_id')::uuid,
        jsonb_build_object('from', v_anterior, 'to', (v_item->>'stock')::integer)
      );
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_stock(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_stock(uuid, jsonb) TO authenticated;
