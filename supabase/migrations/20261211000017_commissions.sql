-- Comissão de venda: regras, lançamentos por item, estorno e pagamento por fechamento.
-- Requer a migration 016 (kits), que define finalize_sale e cancel_sale usados abaixo.

CREATE TABLE IF NOT EXISTS public.commission_settings (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  base text NOT NULL DEFAULT 'net_sale' CHECK (base IN ('net_sale', 'profit')),
  exclude_owner boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.commission_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  scope text NOT NULL CHECK (scope IN ('default', 'seller', 'category', 'product')),
  scope_id uuid,
  percent numeric(6,3) NOT NULL CHECK (percent >= 0 AND percent <= 100),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_commission_rule_target CHECK (
    (scope = 'default' AND scope_id IS NULL) OR (scope <> 'default' AND scope_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_commission_rules_unique
  ON public.commission_rules (tenant_id, scope, COALESCE(scope_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE TABLE IF NOT EXISTS public.commission_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL,
  until_date date NOT NULL,
  total numeric(12,2) NOT NULL,
  paid_by uuid,
  paid_at timestamptz NOT NULL DEFAULT now(),
  notes text
);

CREATE TABLE IF NOT EXISTS public.sale_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  sale_item_id uuid REFERENCES public.sale_items(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'sale' CHECK (kind IN ('sale', 'reversal')),
  base_amount numeric(12,2) NOT NULL,
  percent numeric(6,3) NOT NULL,
  amount numeric(12,2) NOT NULL,
  rule_scope text,
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'paid', 'canceled')),
  payout_id uuid REFERENCES public.commission_payouts(id) ON DELETE SET NULL,
  reversal_of uuid REFERENCES public.sale_commissions(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sale_commissions_seller
  ON public.sale_commissions (tenant_id, seller_id, status);
CREATE INDEX IF NOT EXISTS idx_sale_commissions_sale
  ON public.sale_commissions (sale_id);
CREATE INDEX IF NOT EXISTS idx_commission_payouts_seller
  ON public.commission_payouts (tenant_id, seller_id, paid_at DESC);

ALTER TABLE public.commission_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_commissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS commission_settings_select ON public.commission_settings;
DROP POLICY IF EXISTS commission_rules_select ON public.commission_rules;
DROP POLICY IF EXISTS commission_payouts_select ON public.commission_payouts;
DROP POLICY IF EXISTS sale_commissions_select ON public.sale_commissions;

CREATE POLICY commission_settings_select ON public.commission_settings
  FOR SELECT USING (public.is_tenant_admin(tenant_id));
CREATE POLICY commission_rules_select ON public.commission_rules
  FOR SELECT USING (public.is_tenant_admin(tenant_id));
CREATE POLICY commission_payouts_select ON public.commission_payouts
  FOR SELECT USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (public.is_tenant_admin(tenant_id) OR seller_id = auth.uid())
  );
CREATE POLICY sale_commissions_select ON public.sale_commissions
  FOR SELECT USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (public.is_tenant_admin(tenant_id) OR seller_id = auth.uid())
  );

CREATE OR REPLACE FUNCTION public.save_commission_config(
  p_tenant_id uuid,
  p_settings jsonb,
  p_rules jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Somente o proprietário altera as regras de comissão';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_rules) e
    WHERE e->>'escopo' = 'seller'
      AND NOT EXISTS (
        SELECT 1 FROM public.tenant_members m
        WHERE m.tenant_id = p_tenant_id AND m.user_id = (e->>'escopoId')::uuid
      )
  ) THEN
    RAISE EXCEPTION 'Vendedor inválido em uma das regras';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_rules) e
    WHERE e->>'escopo' = 'category'
      AND NOT EXISTS (
        SELECT 1 FROM public.categories c
        WHERE c.tenant_id = p_tenant_id AND c.id = (e->>'escopoId')::uuid
      )
  ) THEN
    RAISE EXCEPTION 'Categoria inválida em uma das regras';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_rules) e
    WHERE e->>'escopo' = 'product'
      AND NOT EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.tenant_id = p_tenant_id AND p.id = (e->>'escopoId')::uuid
      )
  ) THEN
    RAISE EXCEPTION 'Produto inválido em uma das regras. Salve os produtos antes das regras.';
  END IF;

  INSERT INTO public.commission_settings (tenant_id, enabled, base, exclude_owner, updated_at)
  VALUES (
    p_tenant_id,
    COALESCE((p_settings->>'enabled')::boolean, false),
    COALESCE(NULLIF(p_settings->>'base', ''), 'net_sale'),
    COALESCE((p_settings->>'excluirDono')::boolean, true),
    now()
  )
  ON CONFLICT (tenant_id) DO UPDATE SET
    enabled = EXCLUDED.enabled,
    base = EXCLUDED.base,
    exclude_owner = EXCLUDED.exclude_owner,
    updated_at = now();

  DELETE FROM public.commission_rules WHERE tenant_id = p_tenant_id;

  INSERT INTO public.commission_rules (id, tenant_id, scope, scope_id, percent, active)
  SELECT
    (e->>'id')::uuid,
    p_tenant_id,
    e->>'escopo',
    NULLIF(e->>'escopoId', '')::uuid,
    (e->>'percentual')::numeric,
    COALESCE((e->>'ativo')::boolean, true)
  FROM jsonb_array_elements(p_rules) e;

  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  VALUES (
    p_tenant_id, auth.uid(), 'commission.config', 'commission_rules', p_tenant_id,
    jsonb_build_object('settings', p_settings, 'rules', p_rules)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.pay_commissions(
  p_tenant_id uuid,
  p_seller_id uuid,
  p_until date
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total numeric(12,2);
  v_payout uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Somente o proprietário paga comissões';
  END IF;

  PERFORM 1
  FROM public.sale_commissions sc
  WHERE sc.tenant_id = p_tenant_id
    AND sc.seller_id = p_seller_id
    AND sc.status = 'approved'
    AND sc.payout_id IS NULL
    AND (sc.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= p_until
  FOR UPDATE;

  SELECT COALESCE(SUM(sc.amount), 0)
  INTO v_total
  FROM public.sale_commissions sc
  WHERE sc.tenant_id = p_tenant_id
    AND sc.seller_id = p_seller_id
    AND sc.status = 'approved'
    AND sc.payout_id IS NULL
    AND (sc.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= p_until;

  IF v_total <= 0 THEN
    RAISE EXCEPTION 'Nada a pagar: o saldo do vendedor está zerado ou negativo';
  END IF;

  INSERT INTO public.commission_payouts (tenant_id, seller_id, until_date, total, paid_by)
  VALUES (p_tenant_id, p_seller_id, p_until, v_total, auth.uid())
  RETURNING id INTO v_payout;

  UPDATE public.sale_commissions sc
  SET status = 'paid', payout_id = v_payout
  WHERE sc.tenant_id = p_tenant_id
    AND sc.seller_id = p_seller_id
    AND sc.status = 'approved'
    AND sc.payout_id IS NULL
    AND (sc.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= p_until;

  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  VALUES (
    p_tenant_id, auth.uid(), 'commission.pay', 'commission_payout', v_payout,
    jsonb_build_object('seller', p_seller_id, 'until', p_until, 'total', v_total)
  );

  RETURN v_payout;
END;
$$;

REVOKE ALL ON FUNCTION public.save_commission_config(uuid, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_commission_config(uuid, jsonb, jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.pay_commissions(uuid, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pay_commissions(uuid, uuid, date) TO authenticated;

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
  v_comm record;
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

  SELECT cs.enabled, cs.base, cs.exclude_owner
  INTO v_comm
  FROM public.commission_settings cs
  WHERE cs.tenant_id = p_tenant_id;

  IF FOUND AND v_comm.enabled AND NOT (v_comm.exclude_owner AND v_role = 'owner') THEN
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

  UPDATE public.sale_commissions
  SET status = 'canceled'
  WHERE sale_id = p_sale_id AND status = 'approved' AND payout_id IS NULL;

  INSERT INTO public.sale_commissions (
    tenant_id, sale_id, sale_item_id, seller_id, kind,
    base_amount, percent, amount, rule_scope, status, reversal_of
  )
  SELECT
    tenant_id, sale_id, sale_item_id, seller_id, 'reversal',
    -base_amount, percent, -amount, rule_scope, 'approved', id
  FROM public.sale_commissions
  WHERE sale_id = p_sale_id AND status = 'paid' AND kind = 'sale';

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
