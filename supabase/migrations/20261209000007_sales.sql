-- PDV transacional: venda e cancelamento atômicos no servidor

ALTER TABLE public.sale_items
  ADD COLUMN IF NOT EXISTS line_no integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS variation_label text,
  ADD COLUMN IF NOT EXISTS category_id uuid,
  ADD COLUMN IF NOT EXISTS subcategory_id uuid,
  ADD COLUMN IF NOT EXISTS supplier_id uuid,
  ADD COLUMN IF NOT EXISTS embedded_pct numeric(7,4) NOT NULL DEFAULT 0;

-- Vendas só nascem e mudam pelas funções abaixo; usuários apenas leem
DROP POLICY IF EXISTS sales_all ON public.sales;
DROP POLICY IF EXISTS sale_items_all ON public.sale_items;
DROP POLICY IF EXISTS sale_payments_all ON public.sale_payments;

CREATE POLICY sales_select ON public.sales
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY sale_items_select ON public.sale_items
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY sale_payments_select ON public.sale_payments
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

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

    IF v_variant.stock_quantity < v_qty THEN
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

    UPDATE public.product_variants
    SET stock_quantity = stock_quantity - v_qty
    WHERE id = v_variant.id;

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
    );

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
    SELECT variant_id, SUM(quantity)::integer AS quantidade
    FROM public.sale_items
    WHERE sale_id = p_sale_id AND variant_id IS NOT NULL
    GROUP BY variant_id
  ) devolvido
  WHERE pv.id = devolvido.variant_id AND pv.tenant_id = p_tenant_id;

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
