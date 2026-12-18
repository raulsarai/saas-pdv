-- Etapa 1B: bloqueio por plano dentro das funções de escrita.
-- Segura para reaplicar: create or replace e create table if not exists.

-- 1) Limites numéricos por plano usados pelo banco.
create table if not exists public.plano_limites (
  plano text primary key references public.plans(id) on delete cascade,
  produtos integer,
  fotos integer
);

insert into public.plano_limites (plano, produtos, fotos) values
  ('essencial', 100, 3),
  ('pro', 1000, 5),
  ('scale', null, 8)
on conflict (plano) do update
  set produtos = excluded.produtos,
      fotos = excluded.fotos;

create or replace function public.limite_do_plano(p_tenant_id uuid, p_tipo text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case p_tipo
    when 'produtos' then l.produtos
    when 'fotos' then l.fotos
  end
  from public.plano_limites l
  where l.plano = public.plano_efetivo_interno(p_tenant_id);
$$;

revoke all on function public.limite_do_plano(uuid, text) from public, anon, authenticated;

-- 2) Venda: uso interno, desconto de funcionário, atacado, kits, vários pagamentos e comissão.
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
  p_courtesy_authorized_email text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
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
    p_tenant_id, p_cash_register_id, auth.uid(), v_receipt_number,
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
     AND NOT (v_comm.exclude_owner AND v_role = 'owner') THEN
    INSERT INTO public.sale_commissions (
      tenant_id, sale_id, sale_item_id, seller_id,
      base_amount, percent, amount, rule_scope
    )
    SELECT
      p_tenant_id, v_sale_id, si.id, auth.uid(),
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
          OR (cr.scope = 'seller' AND cr.scope_id = auth.uid())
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

-- 3) Produtos: limite do plano, kits, insumos, fornecedores e fotos.
create or replace function public.replace_products(p_tenant_id uuid, p_products jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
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
  v_limite integer;
  v_fotos integer;
  v_atuais integer;
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada para alterar produtos';
  END IF;

  v_limite := public.limite_do_plano(p_tenant_id, 'produtos');

  IF v_limite IS NOT NULL AND jsonb_array_length(p_products) > v_limite THEN
    SELECT count(*) INTO v_atuais FROM public.products WHERE tenant_id = p_tenant_id;

    IF jsonb_array_length(p_products) > v_atuais THEN
      RAISE EXCEPTION 'O plano permite % produtos ativos. Você enviou %.',
        v_limite, jsonb_array_length(p_products);
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_products) e
    WHERE COALESCE((e->>'ehKit')::boolean, false)
  ) THEN
    PERFORM public.exigir_recurso_db(p_tenant_id, 'prod.kits');
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_products) e
    WHERE jsonb_typeof(e->'insumos') = 'array' AND jsonb_array_length(e->'insumos') > 0
  ) THEN
    PERFORM public.exigir_recurso_db(p_tenant_id, 'prod.insumos');
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_products) e
    WHERE jsonb_typeof(e->'fornecedores') = 'array' AND jsonb_array_length(e->'fornecedores') > 0
       OR NULLIF(e->>'fornecedorId', '') IS NOT NULL
  ) THEN
    PERFORM public.exigir_recurso_db(p_tenant_id, 'prod.fornecedores');
  END IF;

  v_fotos := public.limite_do_plano(p_tenant_id, 'fotos');

  IF v_fotos IS NOT NULL AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_products) e
    WHERE jsonb_typeof(e->'galeria') = 'array' AND jsonb_array_length(e->'galeria') > v_fotos
  ) THEN
    RAISE EXCEPTION 'O plano permite % fotos por produto.', v_fotos;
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
$function$;

-- 4) Fotos: limite do plano.
create or replace function public.set_product_galleries(p_tenant_id uuid, p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
DECLARE
  v_fotos integer;
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada para alterar produtos';
  END IF;

  v_fotos := public.limite_do_plano(p_tenant_id, 'fotos');

  IF v_fotos IS NOT NULL AND EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_items) AS x(id uuid, gallery jsonb)
    WHERE jsonb_typeof(x.gallery) = 'array' AND jsonb_array_length(x.gallery) > v_fotos
  ) THEN
    RAISE EXCEPTION 'O plano permite % fotos por produto.', v_fotos;
  END IF;

  UPDATE public.products p
  SET gallery = COALESCE(x.gallery, '[]'::jsonb)
  FROM jsonb_to_recordset(p_items) AS x(id uuid, gallery jsonb)
  WHERE p.id = x.id
    AND p.tenant_id = p_tenant_id
    AND p.gallery IS DISTINCT FROM COALESCE(x.gallery, '[]'::jsonb);
END;
$function$;

-- 5) Fechamento por forma de pagamento.
create or replace function public.close_cash_register_v2(p_tenant_id uuid, p_register_id uuid, p_counts jsonb, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
DECLARE
  v_role public.member_role;
  v_permitido boolean;
  v_status text;
  v_opening numeric;
  v_suprimentos numeric;
  v_sangrias numeric;
  v_row record;
  v_expected numeric;
  v_counted numeric;
  v_diff numeric;
  v_is_cash boolean;
  v_is_info boolean;
  v_cash_expected numeric := 0;
  v_cash_counted numeric := 0;
  v_cash_diff numeric := 0;
  v_total_diff numeric := 0;
  v_has_diff boolean := false;
  v_result jsonb := '[]'::jsonb;
BEGIN
  SELECT role INTO v_role
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = auth.uid();

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Permissão negada para fechar o caixa';
  END IF;

  PERFORM public.exigir_recurso_db(p_tenant_id, 'caixa.por_forma');

  IF v_role = 'cashier' THEN
    SELECT COALESCE((app_config->'comercial'->>'funcionarioPodeFecharCaixa')::boolean, true)
    INTO v_permitido
    FROM public.store_settings
    WHERE tenant_id = p_tenant_id;

    IF NOT COALESCE(v_permitido, true) THEN
      RAISE EXCEPTION 'Permissão negada para fechar o caixa';
    END IF;
  END IF;

  IF jsonb_typeof(p_counts) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Informe o valor contado de cada forma de pagamento';
  END IF;

  SELECT status, opening_amount INTO v_status, v_opening
  FROM public.cash_sessions
  WHERE id = p_register_id AND tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Caixa não encontrado';
  END IF;

  IF v_status <> 'open' THEN
    RAISE EXCEPTION 'O caixa já está fechado';
  END IF;

  SELECT
    COALESCE(SUM(CASE WHEN type = 'suprimento' THEN amount ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type = 'sangria' THEN amount ELSE 0 END), 0)
  INTO v_suprimentos, v_sangrias
  FROM public.cash_session_movements
  WHERE session_id = p_register_id;

  FOR v_row IN
    WITH vendas AS (
      SELECT
        CASE
          WHEN lower(btrim(sp.method)) IN ('dinheiro', 'espécie', 'especie') THEN 'dinheiro'
          ELSE lower(btrim(sp.method))
        END AS chave,
        min(btrim(sp.method)) AS rotulo,
        COALESCE(SUM(sp.amount), 0) AS total,
        COUNT(DISTINCT s.id) AS qtd
      FROM public.sale_payments sp
      JOIN public.sales s ON s.id = sp.sale_id
      WHERE s.tenant_id = p_tenant_id
        AND s.cash_session_id = p_register_id
        AND s.status = 'completed'
      GROUP BY 1
    ),
    base AS (
      SELECT chave, CASE WHEN chave = 'dinheiro' THEN 'Dinheiro' ELSE rotulo END AS rotulo, total, qtd
      FROM vendas
      UNION ALL
      SELECT 'dinheiro', 'Dinheiro', 0, 0
      WHERE NOT EXISTS (SELECT 1 FROM vendas WHERE chave = 'dinheiro')
    )
    SELECT chave, rotulo, total, qtd FROM base ORDER BY (chave <> 'dinheiro'), rotulo
  LOOP
    v_is_cash := v_row.chave = 'dinheiro';
    v_is_info := v_row.chave = 'cashback';

    v_expected := ROUND(
      v_row.total + CASE WHEN v_is_cash THEN v_opening + v_suprimentos - v_sangrias ELSE 0 END,
      2
    );

    IF v_is_info THEN
      v_counted := v_expected;
    ELSE
      SELECT (c->>'amount')::numeric INTO v_counted
      FROM jsonb_array_elements(p_counts) c
      WHERE CASE
              WHEN lower(btrim(c->>'method')) IN ('dinheiro', 'espécie', 'especie') THEN 'dinheiro'
              ELSE lower(btrim(c->>'method'))
            END = v_row.chave
      LIMIT 1;

      IF v_counted IS NULL THEN
        RAISE EXCEPTION 'Informe o valor contado de %', v_row.rotulo;
      END IF;

      IF v_counted < 0 THEN
        RAISE EXCEPTION 'Valor contado inválido para %', v_row.rotulo;
      END IF;
    END IF;

    v_counted := ROUND(v_counted, 2);
    v_diff := ROUND(v_counted - v_expected, 2);

    INSERT INTO public.cash_session_counts (
      tenant_id, session_id, method, is_cash, expected_amount, counted_amount, difference, sales_count
    ) VALUES (
      p_tenant_id, p_register_id, v_row.rotulo, v_is_cash, v_expected, v_counted, v_diff, v_row.qtd
    );

    v_total_diff := v_total_diff + v_diff;

    IF ABS(v_diff) > 0.009 THEN
      v_has_diff := true;
    END IF;

    IF v_is_cash THEN
      v_cash_expected := v_expected;
      v_cash_counted := v_counted;
      v_cash_diff := v_diff;
    END IF;

    v_result := v_result || jsonb_build_object(
      'method', v_row.rotulo,
      'expected', v_expected,
      'counted', v_counted,
      'difference', v_diff,
      'isCash', v_is_cash,
      'salesCount', v_row.qtd
    );
  END LOOP;

  IF v_has_diff AND length(btrim(COALESCE(p_note, ''))) < 3 THEN
    RAISE EXCEPTION 'Informe a justificativa da diferença';
  END IF;

  UPDATE public.cash_sessions
  SET status = 'closed',
      closed_by = auth.uid(),
      closed_at = now(),
      closing_amount = v_cash_counted,
      expected_amount = v_cash_expected,
      difference = v_cash_diff,
      total_difference = ROUND(v_total_diff, 2),
      notes = COALESCE(NULLIF(btrim(p_note), ''), notes)
  WHERE id = p_register_id;

  RETURN jsonb_build_object(
    'expectedAmount', v_cash_expected,
    'closingAmount', v_cash_counted,
    'difference', v_cash_diff,
    'totalDifference', ROUND(v_total_diff, 2),
    'methods', v_result
  );
END;
$function$;

-- 6) Reabrir venda.
create or replace function public.reopen_sale(p_tenant_id uuid, p_sale_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
DECLARE
  v_role public.member_role;
  v_sale record;
  v_refund numeric := 0;
BEGIN
  SELECT role INTO v_role
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = auth.uid();

  IF v_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Permissão negada';
  END IF;

  PERFORM public.exigir_recurso_db(p_tenant_id, 'pdv.reabrir');

  IF p_reason IS NULL OR length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'Informe o motivo da reabertura';
  END IF;

  SELECT s.id, s.status, s.receipt_number, s.total, s.customer_id,
         s.cashback_refunded, s.cancel_reason
  INTO v_sale
  FROM public.sales s
  WHERE s.id = p_sale_id AND s.tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Venda não encontrada';
  END IF;

  IF v_sale.status <> 'canceled' THEN
    RAISE EXCEPTION 'A venda não está cancelada';
  END IF;

  PERFORM 1
  FROM public.product_variants pv
  WHERE pv.tenant_id = p_tenant_id
    AND pv.id IN (
      SELECT si.variant_id FROM public.sale_items si
      WHERE si.sale_id = p_sale_id AND si.variant_id IS NOT NULL
      UNION
      SELECT sic.variant_id FROM public.sale_item_components sic
      JOIN public.sale_items si2 ON si2.id = sic.sale_item_id
      WHERE si2.sale_id = p_sale_id AND sic.variant_id IS NOT NULL
    )
  ORDER BY pv.id
  FOR UPDATE;

  IF EXISTS (
    WITH necessario AS (
      SELECT si.variant_id, SUM(si.quantity)::integer AS q
      FROM public.sale_items si
      LEFT JOIN public.products p ON p.id = si.product_id
      WHERE si.sale_id = p_sale_id AND si.variant_id IS NOT NULL
        AND NOT COALESCE(p.is_kit, false)
      GROUP BY si.variant_id
      UNION ALL
      SELECT sic.variant_id, SUM(sic.quantity)::integer
      FROM public.sale_item_components sic
      JOIN public.sale_items si ON si.id = sic.sale_item_id
      WHERE si.sale_id = p_sale_id AND sic.variant_id IS NOT NULL
      GROUP BY sic.variant_id
    ), total AS (
      SELECT variant_id, SUM(q)::integer AS q FROM necessario GROUP BY variant_id
    )
    SELECT 1 FROM total t
    JOIN public.product_variants pv ON pv.id = t.variant_id
    WHERE pv.tenant_id = p_tenant_id AND pv.stock_quantity < t.q
  ) THEN
    RAISE EXCEPTION 'Estoque insuficiente para reabrir a venda';
  END IF;

  WITH necessario AS (
    SELECT si.variant_id, SUM(si.quantity)::integer AS q
    FROM public.sale_items si
    LEFT JOIN public.products p ON p.id = si.product_id
    WHERE si.sale_id = p_sale_id AND si.variant_id IS NOT NULL
      AND NOT COALESCE(p.is_kit, false)
    GROUP BY si.variant_id
    UNION ALL
    SELECT sic.variant_id, SUM(sic.quantity)::integer
    FROM public.sale_item_components sic
    JOIN public.sale_items si ON si.id = sic.sale_item_id
    WHERE si.sale_id = p_sale_id AND sic.variant_id IS NOT NULL
    GROUP BY sic.variant_id
  ), total AS (
    SELECT variant_id, SUM(q)::integer AS q FROM necessario GROUP BY variant_id
  )
  UPDATE public.product_variants pv
  SET stock_quantity = pv.stock_quantity - t.q
  FROM total t
  WHERE pv.id = t.variant_id AND pv.tenant_id = p_tenant_id;

  UPDATE public.sales
  SET status = 'completed',
      canceled_at = NULL,
      canceled_by = NULL,
      canceled_by_email = NULL,
      canceled_by_role = NULL,
      cancel_reason = NULL
  WHERE id = p_sale_id;

  UPDATE public.sale_commissions
  SET status = 'approved'
  WHERE sale_id = p_sale_id AND kind = 'sale' AND status = 'canceled' AND payout_id IS NULL;

  UPDATE public.sale_commissions
  SET status = 'canceled'
  WHERE sale_id = p_sale_id AND kind = 'reversal' AND status = 'approved';

  SELECT COALESCE(SUM(amount), 0) INTO v_refund
  FROM public.sale_payments
  WHERE sale_id = p_sale_id AND lower(method) IN ('cashback', 'credito', 'crédito');

  IF v_refund > 0 AND v_sale.customer_id IS NOT NULL AND COALESCE(v_sale.cashback_refunded, false) THEN
    UPDATE public.customers
    SET cashback_balance = cashback_balance - v_refund
    WHERE id = v_sale.customer_id;

    UPDATE public.sales SET cashback_refunded = false WHERE id = p_sale_id;
  END IF;

  DELETE FROM public.cashback_movimentos
  WHERE sale_id = p_sale_id
    AND idempotency_key = 'cancel:' || p_sale_id::text;

  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  VALUES (
    p_tenant_id, auth.uid(), 'sale.reopen', 'sale', p_sale_id,
    jsonb_build_object(
      'reason', left(trim(p_reason), 300),
      'cancel_reason', v_sale.cancel_reason,
      'receipt', v_sale.receipt_number,
      'total', v_sale.total
    )
  );
END;
$function$;

-- 7) Fornecedores.
create or replace function public.replace_suppliers(p_tenant_id uuid, p_suppliers jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
DECLARE
  v_item jsonb;
  v_i integer := 0;
  v_ids uuid[];
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada para alterar fornecedores';
  END IF;

  PERFORM public.exigir_recurso_db(p_tenant_id, 'estoque.fornecedores');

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
$function$;
