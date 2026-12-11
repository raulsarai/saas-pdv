-- Kits (combos): composição, estoque virtual e baixa por componente.
-- Também restaura a regra da migration 008: salvar produtos NÃO sobrescreve o estoque.
-- Requer as migrations 014 (fornecedores múltiplos) e 015 (insumos).

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_kit boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.product_kit_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kit_product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  component_variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  quantity integer NOT NULL DEFAULT 1,
  sort_order integer NOT NULL DEFAULT 0,
  CONSTRAINT uq_product_kit_items UNIQUE (kit_product_id, component_variant_id),
  CONSTRAINT chk_product_kit_items_qty CHECK (quantity > 0)
);

CREATE INDEX IF NOT EXISTS idx_product_kit_items_tenant ON public.product_kit_items (tenant_id);
CREATE INDEX IF NOT EXISTS idx_product_kit_items_component ON public.product_kit_items (component_variant_id);

CREATE TABLE IF NOT EXISTS public.sale_item_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_item_id uuid NOT NULL REFERENCES public.sale_items(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  quantity integer NOT NULL CHECK (quantity > 0)
);

CREATE INDEX IF NOT EXISTS idx_sale_item_components_item ON public.sale_item_components (sale_item_id);

ALTER TABLE public.product_kit_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_item_components ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS product_kit_items_select ON public.product_kit_items;
DROP POLICY IF EXISTS product_kit_items_write ON public.product_kit_items;
DROP POLICY IF EXISTS sale_item_components_select ON public.sale_item_components;

CREATE POLICY product_kit_items_select ON public.product_kit_items
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY product_kit_items_write ON public.product_kit_items
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));
CREATE POLICY sale_item_components_select ON public.sale_item_components
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

CREATE OR REPLACE FUNCTION public.recalc_products_cost(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.products p
  SET supplies_cost = ROUND(COALESCE((
    SELECT SUM(pm.quantity * m.unit_cost)
    FROM public.product_materials pm
    JOIN public.materials m ON m.id = pm.material_id
    WHERE pm.product_id = p.id
  ), 0), 4)
  WHERE p.tenant_id = p_tenant_id;

  UPDATE public.products p
  SET unit_cost = CASE
    WHEN q.total > 0 THEN ROUND(
      (p.purchase_total + p.freight_total + p.packaging_total) / q.total + p.supplies_cost, 4)
    ELSE 0
  END
  FROM (
    SELECT product_id, SUM(purchased_quantity) AS total
    FROM public.product_variants
    WHERE tenant_id = p_tenant_id
    GROUP BY product_id
  ) q
  WHERE q.product_id = p.id AND p.tenant_id = p_tenant_id AND NOT p.is_kit;

  UPDATE public.product_variants v
  SET unit_cost = p.unit_cost
  FROM public.products p
  WHERE v.product_id = p.id AND p.tenant_id = p_tenant_id AND NOT p.is_kit;

  UPDATE public.products p
  SET unit_cost = ROUND(COALESCE((
    SELECT SUM(ki.quantity * pv.unit_cost)
    FROM public.product_kit_items ki
    JOIN public.product_variants pv ON pv.id = ki.component_variant_id
    WHERE ki.kit_product_id = p.id
  ), 0) + p.supplies_cost, 4)
  WHERE p.tenant_id = p_tenant_id AND p.is_kit;

  UPDATE public.product_variants v
  SET unit_cost = p.unit_cost
  FROM public.products p
  WHERE v.product_id = p.id AND p.tenant_id = p_tenant_id AND p.is_kit;
END;
$$;

REVOKE ALL ON FUNCTION public.recalc_products_cost(uuid) FROM PUBLIC, anon, authenticated;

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
  v_is_kit boolean;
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

    v_is_kit := COALESCE((v_item->>'ehKit')::boolean, false);

    IF v_is_kit THEN
      v_unit := 0;
    END IF;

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
      sort_order, created_at, is_kit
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
      COALESCE(NULLIF(v_item->>'criadoEm', '')::timestamptz, now()),
      v_is_kit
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
      sort_order = EXCLUDED.sort_order,
      is_kit = EXCLUDED.is_kit;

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

    IF jsonb_typeof(v_item->'insumos') = 'array' THEN
      IF EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_item->'insumos') e
        WHERE NOT EXISTS (
          SELECT 1 FROM public.materials m
          WHERE m.tenant_id = p_tenant_id AND m.id = (e->>'insumoId')::uuid
        )
      ) THEN
        RAISE EXCEPTION 'Insumo não encontrado. Salve os insumos antes dos produtos.';
      END IF;

      DELETE FROM public.product_materials
      WHERE tenant_id = p_tenant_id AND product_id = (v_item->>'id')::uuid;

      INSERT INTO public.product_materials (
        tenant_id, product_id, material_id, quantity, sort_order
      )
      SELECT
        p_tenant_id,
        (v_item->>'id')::uuid,
        (e.item->>'insumoId')::uuid,
        (e.item->>'quantidade')::numeric,
        (e.ord - 1)::integer
      FROM jsonb_array_elements(v_item->'insumos') WITH ORDINALITY AS e(item, ord)
      ON CONFLICT (product_id, material_id) DO NOTHING;
    END IF;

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
        CASE WHEN v_is_kit THEN 0 ELSE (v_var->>'estoque')::integer END,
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

  DELETE FROM public.product_kit_items WHERE tenant_id = p_tenant_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_products)
  LOOP
    IF COALESCE((v_item->>'ehKit')::boolean, false) THEN
      IF jsonb_typeof(v_item->'kit') IS DISTINCT FROM 'array'
         OR jsonb_array_length(v_item->'kit') = 0 THEN
        RAISE EXCEPTION 'Kit sem itens: %', v_item->>'nome';
      END IF;

      IF EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_item->'kit') e
        WHERE NOT EXISTS (
          SELECT 1
          FROM public.product_variants pv
          JOIN public.products p ON p.id = pv.product_id
          WHERE pv.tenant_id = p_tenant_id
            AND pv.id = (e->>'varianteId')::uuid
            AND NOT p.is_kit
            AND p.id <> (v_item->>'id')::uuid
        )
      ) THEN
        RAISE EXCEPTION 'Componente inválido no kit %: use variações de produtos que não sejam kits', v_item->>'nome';
      END IF;

      INSERT INTO public.product_kit_items (
        tenant_id, kit_product_id, component_variant_id, quantity, sort_order
      )
      SELECT
        p_tenant_id,
        (v_item->>'id')::uuid,
        (e.item->>'varianteId')::uuid,
        (e.item->>'quantidade')::integer,
        (e.ord - 1)::integer
      FROM jsonb_array_elements(v_item->'kit') WITH ORDINALITY AS e(item, ord)
      ON CONFLICT (kit_product_id, component_variant_id) DO NOTHING;
    END IF;
  END LOOP;

  PERFORM public.recalc_products_cost(p_tenant_id);
END;
$$;

REVOKE ALL ON FUNCTION public.replace_products(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_products(uuid, jsonb) TO authenticated;


REVOKE ALL ON FUNCTION public.replace_products(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_products(uuid, jsonb) TO authenticated;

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
    SELECT pv.stock_quantity, pv.sku, p.name, p.is_kit
    INTO v_variant
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = (v_item->>'variant_id')::uuid
      AND pv.tenant_id = p_tenant_id
    FOR UPDATE OF pv;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Variação não encontrada';
    END IF;

    IF v_variant.is_kit THEN
      CONTINUE;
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

CREATE OR REPLACE FUNCTION public.finalize_sale(
  p_tenant_id uuid,
  p_cash_register_id uuid,
  p_idempotency_key text,
  p_customer_name text,
  p_discount numeric,
  p_items jsonb,
  p_payments jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role public.member_role;
  v_sale_id uuid;
  v_sale_item_id uuid;
  v_receipt_number bigint;
  v_item jsonb;
  v_payment jsonb;
  v_variant record;
  v_qty integer;
  v_line integer := 0;
  v_unit_price numeric(12,2);
  v_line_total numeric(12,2);
  v_embedded_pct numeric(7,4);
  v_subtotal numeric(12,2) := 0;
  v_total_cost numeric(12,2) := 0;
  v_discount numeric(12,2);
  v_total numeric(12,2);
  v_factor numeric := 1;
  v_embedded_total numeric(12,2);
  v_payments_total numeric(12,2) := 0;
  v_max_discount numeric;
BEGIN
  SELECT role INTO v_role
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = auth.uid();

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Acesso negado ao tenant informado';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO v_sale_id
    FROM public.sales
    WHERE tenant_id = p_tenant_id AND idempotency_key = p_idempotency_key;

    IF v_sale_id IS NOT NULL THEN
      RETURN v_sale_id;
    END IF;
  END IF;

  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Carrinho vazio';
  END IF;

  IF jsonb_typeof(p_payments) IS DISTINCT FROM 'array' OR jsonb_array_length(p_payments) = 0 THEN
    RAISE EXCEPTION 'Informe o pagamento';
  END IF;

  v_discount := ROUND(GREATEST(COALESCE(p_discount, 0), 0), 2);

  UPDATE public.store_settings
  SET next_receipt_number = next_receipt_number + 1
  WHERE tenant_id = p_tenant_id
  RETURNING next_receipt_number - 1 INTO v_receipt_number;

  IF v_receipt_number IS NULL THEN
    RAISE EXCEPTION 'Configurações da loja não encontradas';
  END IF;

  INSERT INTO public.sales (
    tenant_id, cash_register_id, seller_id, receipt_number,
    idempotency_key, customer_name, discount
  ) VALUES (
    p_tenant_id, p_cash_register_id, auth.uid(), v_receipt_number,
    p_idempotency_key, NULLIF(p_customer_name, ''), v_discount
  )
  RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::integer;

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantidade inválida';
    END IF;

    SELECT
      pv.id,
      pv.product_id,
      pv.sku,
      pv.stock_quantity,
      pv.unit_cost,
      p.name AS product_name,
      p.is_kit,
      p.retail_price,
      p.wholesale_price,
      p.card_fee_pct,
      p.sales_tax_pct,
      p.fixed_cost_pct,
      p.category_id,
      p.subcategory_id,
      p.supplier_id
    INTO v_variant
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = (v_item->>'variant_id')::uuid
      AND pv.tenant_id = p_tenant_id
    FOR UPDATE OF pv;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Variação não encontrada: %', v_item->>'variant_id';
    END IF;

    IF v_variant.is_kit THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.product_kit_items
        WHERE kit_product_id = v_variant.product_id AND tenant_id = p_tenant_id
      ) THEN
        RAISE EXCEPTION 'Kit sem componentes: %', v_variant.product_name;
      END IF;

      PERFORM 1
      FROM public.product_variants pv
      WHERE pv.id IN (
        SELECT component_variant_id FROM public.product_kit_items
        WHERE kit_product_id = v_variant.product_id AND tenant_id = p_tenant_id
      )
      ORDER BY pv.id
      FOR UPDATE;

      IF EXISTS (
        SELECT 1
        FROM public.product_kit_items ki
        JOIN public.product_variants pv ON pv.id = ki.component_variant_id
        WHERE ki.kit_product_id = v_variant.product_id
          AND ki.tenant_id = p_tenant_id
          AND pv.stock_quantity < ki.quantity * v_qty
      ) THEN
        RAISE EXCEPTION 'Estoque insuficiente para montar o kit %', v_variant.product_name;
      END IF;
    ELSIF v_variant.stock_quantity < v_qty THEN
      RAISE EXCEPTION 'Estoque insuficiente para % (disponível: %)',
        COALESCE(v_variant.sku, v_variant.product_name), v_variant.stock_quantity;
    END IF;

    IF v_role IN ('owner', 'manager') AND (v_item->>'unit_price') IS NOT NULL THEN
      v_unit_price := ROUND((v_item->>'unit_price')::numeric, 2);
    ELSIF (v_item->>'modality') = 'atacado' THEN
      v_unit_price := v_variant.wholesale_price;
    ELSE
      v_unit_price := v_variant.retail_price;
    END IF;

    v_line_total := ROUND(v_qty * v_unit_price, 2);
    v_embedded_pct := v_variant.card_fee_pct + v_variant.sales_tax_pct + v_variant.fixed_cost_pct;
    v_line := v_line + 1;

    IF NOT v_variant.is_kit THEN
      UPDATE public.product_variants
      SET stock_quantity = stock_quantity - v_qty
      WHERE id = v_variant.id;
    END IF;

    INSERT INTO public.sale_items (
      tenant_id, sale_id, product_id, variant_id, product_name, sku, modality,
      quantity, unit_price, unit_cost, embedded_cost_amount, line_total,
      line_no, attributes, variation_label, category_id, subcategory_id,
      supplier_id, embedded_pct
    ) VALUES (
      p_tenant_id, v_sale_id, v_variant.product_id, v_variant.id,
      v_variant.product_name, v_variant.sku,
      (v_item->>'modality')::public.sale_modality,
      v_qty, v_unit_price, v_variant.unit_cost,
      ROUND(v_line_total * v_embedded_pct / 100, 2), v_line_total,
      v_line,
      COALESCE(v_item->'valores', '{}'::jsonb),
      NULLIF(v_item->>'rotulo', ''),
      v_variant.category_id, v_variant.subcategory_id, v_variant.supplier_id,
      v_embedded_pct
    )
    RETURNING id INTO v_sale_item_id;

    IF v_variant.is_kit THEN
      INSERT INTO public.sale_item_components (tenant_id, sale_item_id, variant_id, quantity)
      SELECT p_tenant_id, v_sale_item_id, ki.component_variant_id, ki.quantity * v_qty
      FROM public.product_kit_items ki
      WHERE ki.kit_product_id = v_variant.product_id AND ki.tenant_id = p_tenant_id;

      UPDATE public.product_variants pv
      SET stock_quantity = pv.stock_quantity - ki.quantity * v_qty
      FROM public.product_kit_items ki
      WHERE ki.component_variant_id = pv.id
        AND ki.kit_product_id = v_variant.product_id
        AND ki.tenant_id = p_tenant_id;
    END IF;

    v_subtotal := v_subtotal + v_line_total;
    v_total_cost := v_total_cost + ROUND(v_qty * v_variant.unit_cost, 2);
  END LOOP;

  SELECT max_pdv_discount_pct INTO v_max_discount
  FROM public.store_settings
  WHERE tenant_id = p_tenant_id;

  IF v_discount > ROUND(v_subtotal * COALESCE(v_max_discount, 100) / 100, 2) + 0.01 THEN
    RAISE EXCEPTION 'Desconto acima do limite permitido';
  END IF;

  v_total := GREATEST(v_subtotal - v_discount, 0);
  v_factor := CASE WHEN v_subtotal > 0 THEN v_total / v_subtotal ELSE 1 END;

  UPDATE public.sale_items
  SET embedded_cost_amount = ROUND(embedded_cost_amount * v_factor, 2)
  WHERE sale_id = v_sale_id;

  SELECT COALESCE(SUM(embedded_cost_amount), 0) INTO v_embedded_total
  FROM public.sale_items
  WHERE sale_id = v_sale_id;

  FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments)
  LOOP
    v_payments_total := v_payments_total + (v_payment->>'amount')::numeric;

    INSERT INTO public.sale_payments (tenant_id, sale_id, method, amount)
    VALUES (p_tenant_id, v_sale_id, v_payment->>'method', (v_payment->>'amount')::numeric);
  END LOOP;

  IF ABS(v_payments_total - v_total) > 0.01 THEN
    RAISE EXCEPTION 'Soma dos pagamentos (%) difere do total da venda (%)',
      v_payments_total, v_total;
  END IF;

  UPDATE public.sales
  SET
    subtotal = v_subtotal,
    total = v_total,
    total_cost = v_total_cost,
    embedded_costs = v_embedded_total,
    net_profit = v_total - v_total_cost - v_embedded_total
  WHERE id = v_sale_id;

  RETURN v_sale_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_sale(
  p_tenant_id uuid,
  p_sale_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_status public.sale_status;
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada para cancelar vendas';
  END IF;

  SELECT status INTO v_status
  FROM public.sales
  WHERE id = p_sale_id AND tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Venda não encontrada';
  END IF;

  IF v_status = 'canceled' THEN
    RETURN;
  END IF;

  UPDATE public.product_variants pv
  SET stock_quantity = pv.stock_quantity + devolvido.quantidade
  FROM (
    SELECT si.variant_id, SUM(si.quantity)::integer AS quantidade
    FROM public.sale_items si
    LEFT JOIN public.products p ON p.id = si.product_id
    WHERE si.sale_id = p_sale_id
      AND si.variant_id IS NOT NULL
      AND NOT COALESCE(p.is_kit, false)
    GROUP BY si.variant_id
  ) devolvido
  WHERE pv.id = devolvido.variant_id AND pv.tenant_id = p_tenant_id;

  UPDATE public.product_variants pv
  SET stock_quantity = pv.stock_quantity + componentes.quantidade
  FROM (
    SELECT sic.variant_id, SUM(sic.quantity)::integer AS quantidade
    FROM public.sale_item_components sic
    JOIN public.sale_items si ON si.id = sic.sale_item_id
    WHERE si.sale_id = p_sale_id AND sic.variant_id IS NOT NULL
    GROUP BY sic.variant_id
  ) componentes
  WHERE pv.id = componentes.variant_id AND pv.tenant_id = p_tenant_id;

  UPDATE public.sales SET status = 'canceled' WHERE id = p_sale_id;

  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  VALUES (
    p_tenant_id, auth.uid(), 'sale.cancel', 'sale', p_sale_id,
    jsonb_build_object('reason', COALESCE(p_reason, ''))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_sale(uuid, uuid, text, text, numeric, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finalize_sale(uuid, uuid, text, text, numeric, jsonb, jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.cancel_sale(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_sale(uuid, uuid, text) TO authenticated;
