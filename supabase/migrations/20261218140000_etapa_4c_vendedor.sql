-- Etapa 4C: escolher o vendedor da venda.
-- A venda passa a aceitar p_seller_user_id; sem ele, vale o usuário logado.

drop function if exists public.finalize_sale(
  uuid, uuid, text, text, numeric, jsonb, jsonb, numeric, numeric,
  uuid, text, text, uuid, text, boolean, text, uuid, text
);

create or replace function public.finalize_sale(
  p_tenant_id uuid,
  p_cash_register_id uuid,
  p_idempotency_key text,
  p_customer_name text,
  p_discount numeric,
  p_items jsonb,
  p_payments jsonb,
  p_employee_discount numeric default 0,
  p_employee_discount_pct numeric default 0,
  p_employee_user_id uuid default null,
  p_employee_name text default null,
  p_employee_role text default null,
  p_authorized_by uuid default null,
  p_authorized_email text default null,
  p_courtesy boolean default false,
  p_courtesy_reason text default null,
  p_courtesy_authorized_by uuid default null,
  p_courtesy_authorized_email text default null,
  p_seller_user_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
DECLARE
  v_role public.member_role;
  v_seller uuid := auth.uid();
  v_seller_role public.member_role;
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
  v_employee numeric(12,2) := ROUND(GREATEST(COALESCE(p_employee_discount, 0), 0), 2);
  v_courtesy boolean := COALESCE(p_courtesy, false);
  v_total numeric(12,2);
  v_factor numeric := 1;
  v_embedded_total numeric(12,2);
  v_payments_total numeric(12,2) := 0;
  v_max_discount numeric;
  v_comm record;
BEGIN
  SELECT role INTO v_role
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = auth.uid();

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Acesso negado ao tenant informado';
  END IF;

  IF p_seller_user_id IS NOT NULL AND p_seller_user_id <> auth.uid() THEN
    IF v_role NOT IN ('owner', 'manager') THEN
      RAISE EXCEPTION 'Somente dono ou gerente pode registrar venda para outro vendedor';
    END IF;

    SELECT role INTO v_seller_role
    FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = p_seller_user_id;

    IF v_seller_role IS NULL THEN
      RAISE EXCEPTION 'Vendedor não pertence à equipe';
    END IF;

    v_seller := p_seller_user_id;
  ELSE
    v_seller_role := v_role;
  END IF;

  IF v_courtesy THEN
    PERFORM public.exigir_recurso_db(p_tenant_id, 'pdv.cortesia');
  END IF;

  IF v_employee > 0 THEN
    PERFORM public.exigir_recurso_db(p_tenant_id, 'pdv.desc_funcionario');
  END IF;

  IF NOT v_courtesy AND jsonb_typeof(p_payments) = 'array' AND jsonb_array_length(p_payments) > 1 THEN
    PERFORM public.exigir_recurso_db(p_tenant_id, 'pdv.multi_pagamento');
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

  IF NOT v_courtesy AND (
    jsonb_typeof(p_payments) IS DISTINCT FROM 'array' OR jsonb_array_length(p_payments) = 0
  ) THEN
    RAISE EXCEPTION 'Informe o pagamento';
  END IF;

  IF v_courtesy THEN
    IF p_courtesy_reason IS NULL OR length(trim(p_courtesy_reason)) < 3 THEN
      RAISE EXCEPTION 'Informe o motivo do uso interno';
    END IF;

    IF p_courtesy_authorized_by IS NULL THEN
      RAISE EXCEPTION 'Uso interno sem autorização administrativa';
    END IF;

    IF v_employee > 0 THEN
      RAISE EXCEPTION 'Uso interno não pode ser combinado com desconto de funcionário';
    END IF;
  END IF;

  IF v_employee > 0 AND p_employee_user_id IS NULL THEN
    RAISE EXCEPTION 'Informe o funcionário que recebe o desconto';
  END IF;

  IF v_employee > 0 AND p_authorized_by IS NULL THEN
    RAISE EXCEPTION 'Desconto de funcionário sem autorização administrativa';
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
    idempotency_key, customer_name, discount,
    employee_discount, employee_discount_pct, employee_user_id, employee_name, employee_role,
    employee_authorized_by, employee_authorized_email,
    is_courtesy, courtesy_reason, courtesy_authorized_by, courtesy_authorized_email
  ) VALUES (
    p_tenant_id, p_cash_register_id, v_seller, v_receipt_number,
    p_idempotency_key, NULLIF(p_customer_name, ''), v_discount,
    v_employee, COALESCE(p_employee_discount_pct, 0), p_employee_user_id, p_employee_name, p_employee_role,
    p_authorized_by, p_authorized_email,
    v_courtesy, p_courtesy_reason, p_courtesy_authorized_by, p_courtesy_authorized_email
  )
  RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::integer;

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantidade inválida';
    END IF;

    SELECT
      pv.id, pv.product_id, pv.sku, pv.stock_quantity, pv.unit_cost,
      p.name AS product_name, p.is_kit, p.retail_price, p.wholesale_price,
      p.card_fee_pct, p.sales_tax_pct, p.fixed_cost_pct,
      p.category_id, p.subcategory_id, p.supplier_id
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
      PERFORM public.exigir_recurso_db(p_tenant_id, 'pdv.kits');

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

    IF (v_item->>'modality') = 'atacado' THEN
      PERFORM public.exigir_recurso_db(p_tenant_id, 'pdv.atacado');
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

  IF v_courtesy THEN
    v_discount := v_subtotal;
  ELSE
    SELECT max_pdv_discount_pct INTO v_max_discount
    FROM public.store_settings
    WHERE tenant_id = p_tenant_id;

    IF v_discount > ROUND(v_subtotal * COALESCE(v_max_discount, 100) / 100, 2) + 0.01 THEN
      RAISE EXCEPTION 'Desconto acima do limite permitido';
    END IF;
  END IF;

  v_total := CASE
    WHEN v_courtesy THEN 0
    ELSE GREATEST(v_subtotal - v_discount - v_employee, 0)
  END;
  v_factor := CASE WHEN v_subtotal > 0 THEN v_total / v_subtotal ELSE 1 END;

  UPDATE public.sale_items
  SET embedded_cost_amount = ROUND(embedded_cost_amount * v_factor, 2)
  WHERE sale_id = v_sale_id;

  SELECT COALESCE(SUM(embedded_cost_amount), 0) INTO v_embedded_total
  FROM public.sale_items
  WHERE sale_id = v_sale_id;

  SELECT cs.enabled, cs.base, cs.exclude_owner
  INTO v_comm
  FROM public.commission_settings cs
  WHERE cs.tenant_id = p_tenant_id;

  IF NOT v_courtesy AND FOUND AND v_comm.enabled
     AND public.libera_recurso_db(p_tenant_id, 'comissoes.modulo')
     AND NOT (v_comm.exclude_owner AND v_seller_role = 'owner') THEN
    INSERT INTO public.sale_commissions (
      tenant_id, sale_id, sale_item_id, seller_id,
      base_amount, percent, amount, rule_scope
    )
    SELECT
      p_tenant_id, v_sale_id, si.id, v_seller,
      b.base, r.percent, ROUND(b.base * r.percent / 100, 2), r.scope
    FROM public.sale_items si
    CROSS JOIN LATERAL (
      SELECT CASE
        WHEN v_comm.base = 'profit' THEN GREATEST(
          ROUND(si.line_total * v_factor, 2)
            - ROUND(si.quantity * si.unit_cost, 2)
            - si.embedded_cost_amount, 0)
        ELSE ROUND(si.line_total * v_factor, 2)
      END AS base
    ) b
    CROSS JOIN LATERAL (
      SELECT cr.percent, cr.scope
      FROM public.commission_rules cr
      WHERE cr.tenant_id = p_tenant_id
        AND cr.active
        AND (
          (cr.scope = 'product' AND cr.scope_id = si.product_id)
          OR (cr.scope = 'category' AND cr.scope_id = si.category_id)
          OR (cr.scope = 'seller' AND cr.scope_id = v_seller)
          OR cr.scope = 'default'
        )
      ORDER BY CASE cr.scope
        WHEN 'product' THEN 1
        WHEN 'category' THEN 2
        WHEN 'seller' THEN 3
        ELSE 4
      END
      LIMIT 1
    ) r
    WHERE si.sale_id = v_sale_id;
  END IF;

  IF NOT v_courtesy THEN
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
  END IF;

  UPDATE public.sales
  SET
    subtotal = v_subtotal,
    discount = v_discount,
    total = v_total,
    total_cost = v_total_cost,
    embedded_costs = v_embedded_total,
    net_profit = v_total - v_total_cost - v_embedded_total
  WHERE id = v_sale_id;

  RETURN v_sale_id;
END;
$function$;

revoke all on function public.finalize_sale(
  uuid, uuid, text, text, numeric, jsonb, jsonb, numeric, numeric,
  uuid, text, text, uuid, text, boolean, text, uuid, text, uuid
) from public, anon;

grant execute on function public.finalize_sale(
  uuid, uuid, text, text, numeric, jsonb, jsonb, numeric, numeric,
  uuid, text, text, uuid, text, boolean, text, uuid, text, uuid
) to authenticated;
