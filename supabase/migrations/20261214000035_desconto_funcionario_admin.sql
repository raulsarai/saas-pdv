-- Desconto de funcionário com autorização administrativa

ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS employee_user_id uuid,
  ADD COLUMN IF NOT EXISTS employee_name text,
  ADD COLUMN IF NOT EXISTS employee_role text,
  ADD COLUMN IF NOT EXISTS employee_discount_pct numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS employee_authorized_by uuid,
  ADD COLUMN IF NOT EXISTS employee_authorized_email text;

ALTER TABLE public.sales
  DROP CONSTRAINT IF EXISTS sales_employee_role_check;

ALTER TABLE public.sales
  ADD CONSTRAINT sales_employee_role_check
  CHECK (employee_role IS NULL OR employee_role IN ('owner', 'manager', 'cashier'));

DROP FUNCTION IF EXISTS public.finalize_sale(uuid, uuid, text, text, numeric, jsonb, jsonb, numeric, numeric);

CREATE OR REPLACE FUNCTION public.finalize_sale(
  p_tenant_id uuid,
  p_cash_register_id uuid,
  p_idempotency_key text,
  p_customer_name text,
  p_discount numeric,
  p_items jsonb,
  p_payments jsonb,
  p_employee_discount numeric DEFAULT 0,
  p_employee_discount_pct numeric DEFAULT 0,
  p_employee_user_id uuid DEFAULT NULL,
  p_employee_name text DEFAULT NULL,
  p_employee_role text DEFAULT NULL,
  p_authorized_by uuid DEFAULT NULL,
  p_authorized_email text DEFAULT NULL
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
  v_unit_price numeric(12,2);
  v_line_total numeric(12,2);
  v_embedded_pct numeric(7,4);
  v_line_embedded numeric(12,2);
  v_subtotal numeric(12,2) := 0;
  v_total_cost numeric(12,2) := 0;
  v_embedded_costs numeric(12,2) := 0;
  v_total numeric(12,2) := 0;
  v_discount numeric(12,2) := COALESCE(p_discount, 0);
  v_employee numeric(12,2) := COALESCE(p_employee_discount, 0);
  v_payments_total numeric(12,2) := 0;
BEGIN
  SELECT role INTO v_role
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = auth.uid();

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Acesso negado ao tenant informado';
  END IF;

  IF v_employee < 0 THEN
    RAISE EXCEPTION 'Desconto de funcionário inválido';
  END IF;

  IF v_employee > 0 AND p_employee_user_id IS NULL THEN
    RAISE EXCEPTION 'Informe o funcionário que recebe o desconto';
  END IF;

  IF v_employee > 0 AND p_authorized_by IS NULL THEN
    RAISE EXCEPTION 'Desconto de funcionário sem autorização administrativa';
  END IF;

  SELECT id INTO v_sale_id
  FROM public.sales
  WHERE tenant_id = p_tenant_id AND idempotency_key = p_idempotency_key;

  IF v_sale_id IS NOT NULL THEN
    RETURN v_sale_id;
  END IF;

  UPDATE public.store_settings
  SET next_receipt_number = next_receipt_number + 1
  WHERE tenant_id = p_tenant_id
  RETURNING next_receipt_number - 1 INTO v_receipt_number;

  IF v_receipt_number IS NULL THEN
    RAISE EXCEPTION 'Configurações da loja não encontradas';
  END IF;

  INSERT INTO public.sales (
    tenant_id, cash_register_id, seller_id, receipt_number, idempotency_key,
    customer_name, discount, employee_discount, employee_discount_pct,
    employee_user_id, employee_name, employee_role,
    employee_authorized_by, employee_authorized_email
  ) VALUES (
    p_tenant_id, p_cash_register_id, auth.uid(), v_receipt_number, p_idempotency_key,
    p_customer_name, v_discount, v_employee, COALESCE(p_employee_discount_pct, 0),
    p_employee_user_id, p_employee_name, p_employee_role,
    p_authorized_by, p_authorized_email
  )
  RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    SELECT
      pv.id, pv.product_id, pv.sku, pv.stock_quantity, pv.unit_cost,
      p.name AS product_name, p.retail_price, p.wholesale_price,
      p.card_fee_pct, p.sales_tax_pct, p.fixed_cost_pct
    INTO v_variant
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = (v_item->>'variant_id')::uuid
      AND pv.tenant_id = p_tenant_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Variação não encontrada: %', v_item->>'variant_id';
    END IF;

    IF v_variant.stock_quantity < (v_item->>'quantity')::integer THEN
      RAISE EXCEPTION 'Estoque insuficiente para %', COALESCE(v_variant.sku, v_variant.product_name);
    END IF;

    IF v_role IN ('owner', 'manager') AND (v_item->>'unit_price') IS NOT NULL THEN
      v_unit_price := (v_item->>'unit_price')::numeric;
    ELSIF (v_item->>'modality') = 'atacado' THEN
      v_unit_price := v_variant.wholesale_price;
    ELSE
      v_unit_price := v_variant.retail_price;
    END IF;

    v_line_total := (v_item->>'quantity')::integer * v_unit_price;
    v_embedded_pct := (v_variant.card_fee_pct + v_variant.sales_tax_pct + v_variant.fixed_cost_pct) / 100.0;
    v_line_embedded := ROUND(v_line_total * v_embedded_pct, 2);

    UPDATE public.product_variants
    SET stock_quantity = stock_quantity - (v_item->>'quantity')::integer
    WHERE id = v_variant.id;

    INSERT INTO public.sale_items (
      tenant_id, sale_id, product_id, variant_id, product_name, sku,
      modality, quantity, unit_price, unit_cost, embedded_cost_amount, line_total
    ) VALUES (
      p_tenant_id, v_sale_id, v_variant.product_id, v_variant.id, v_variant.product_name, v_variant.sku,
      (v_item->>'modality')::public.sale_modality, (v_item->>'quantity')::integer,
      v_unit_price, v_variant.unit_cost, v_line_embedded, v_line_total
    );

    v_subtotal := v_subtotal + v_line_total;
    v_total_cost := v_total_cost + ((v_item->>'quantity')::integer * v_variant.unit_cost);
    v_embedded_costs := v_embedded_costs + v_line_embedded;
  END LOOP;

  v_total := GREATEST(v_subtotal - v_discount - v_employee, 0);

  FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments)
  LOOP
    v_payments_total := v_payments_total + (v_payment->>'amount')::numeric;

    INSERT INTO public.sale_payments (tenant_id, sale_id, method, amount)
    VALUES (p_tenant_id, v_sale_id, v_payment->>'method', (v_payment->>'amount')::numeric);
  END LOOP;

  IF ABS(v_payments_total - v_total) > 0.01 THEN
    RAISE EXCEPTION 'Soma dos pagamentos (%) difere do total da venda (%)', v_payments_total, v_total;
  END IF;

  UPDATE public.sales
  SET
    subtotal = v_subtotal,
    total = v_total,
    total_cost = v_total_cost,
    embedded_costs = v_embedded_costs,
    net_profit = v_total - v_total_cost - v_embedded_costs
  WHERE id = v_sale_id;

  RETURN v_sale_id;
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_sale(uuid, uuid, text, text, numeric, jsonb, jsonb, numeric, numeric, uuid, text, text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finalize_sale(uuid, uuid, text, text, numeric, jsonb, jsonb, numeric, numeric, uuid, text, text, uuid, text) TO authenticated;
