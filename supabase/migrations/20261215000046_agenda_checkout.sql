-- Agenda fase 2: atendimento vira venda, com comissão por serviço e por profissional
-- e baixa automática dos insumos configurados no serviço.

-- Comissão definida no serviço e, opcionalmente, no vínculo profissional x serviço
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS commission_pct numeric(6,3)
  CHECK (commission_pct IS NULL OR (commission_pct >= 0 AND commission_pct <= 100));

ALTER TABLE public.professional_services
  ADD COLUMN IF NOT EXISTS commission_pct numeric(6,3)
  CHECK (commission_pct IS NULL OR (commission_pct >= 0 AND commission_pct <= 100));

-- Itens de serviço dentro da venda
ALTER TABLE public.sale_items
  ADD COLUMN IF NOT EXISTS service_id uuid,
  ADD COLUMN IF NOT EXISTS service_category_id uuid,
  ADD COLUMN IF NOT EXISTS professional_id uuid,
  ADD COLUMN IF NOT EXISTS appointment_id uuid;

ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS appointment_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_appointment
  ON public.sales (tenant_id, appointment_id) WHERE appointment_id IS NOT NULL;

-- Comissão: guarda o profissional que executou, mesmo quando não tem login
ALTER TABLE public.sale_commissions
  ADD COLUMN IF NOT EXISTS professional_id uuid,
  ADD COLUMN IF NOT EXISTS professional_name text;

CREATE OR REPLACE FUNCTION public.checkout_appointment(
  p_tenant_id uuid,
  p_appointment_id uuid,
  p_cash_register_id uuid,
  p_discount numeric,
  p_payments jsonb,
  p_idempotency_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role public.member_role;
  v_appt record;
  v_sale_id uuid;
  v_sale_existente uuid;
  v_receipt bigint;
  v_item record;
  v_payment jsonb;
  v_line integer := 0;
  v_subtotal numeric(12,2) := 0;
  v_total_cost numeric(12,2) := 0;
  v_discount numeric(12,2);
  v_total numeric(12,2);
  v_factor numeric := 1;
  v_payments_total numeric(12,2) := 0;
  v_max_discount numeric;
  v_commission_total numeric(12,2) := 0;
  v_prof record;
  v_pct numeric(6,3);
  v_base numeric(12,2);
  v_amount numeric(12,2);
  v_cash_session uuid;
BEGIN
  SELECT role INTO v_role
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = auth.uid();

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO v_sale_existente
    FROM public.sales
    WHERE tenant_id = p_tenant_id AND idempotency_key = p_idempotency_key;

    IF v_sale_existente IS NOT NULL THEN
      RETURN jsonb_build_object('sale_id', v_sale_existente, 'repetido', true);
    END IF;
  END IF;

  SELECT a.id, a.status, a.customer_name, a.total
  INTO v_appt
  FROM public.appointments a
  WHERE a.id = p_appointment_id AND a.tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Agendamento não encontrado';
  END IF;

  IF v_appt.status = 'completed' THEN
    RAISE EXCEPTION 'Este atendimento já foi concluído';
  END IF;

  IF v_appt.status IN ('canceled', 'no_show') THEN
    RAISE EXCEPTION 'Atendimento cancelado ou com falta não pode ser faturado';
  END IF;

  SELECT id INTO v_sale_existente
  FROM public.sales
  WHERE tenant_id = p_tenant_id AND appointment_id = p_appointment_id;

  IF v_sale_existente IS NOT NULL THEN
    RAISE EXCEPTION 'Este atendimento já foi faturado';
  END IF;

  IF jsonb_typeof(p_payments) IS DISTINCT FROM 'array' OR jsonb_array_length(p_payments) = 0 THEN
    RAISE EXCEPTION 'Informe a forma de pagamento';
  END IF;

  v_cash_session := p_cash_register_id;

  IF v_cash_session IS NULL THEN
    SELECT id INTO v_cash_session
    FROM public.cash_sessions
    WHERE tenant_id = p_tenant_id AND status = 'open'
    ORDER BY opened_at DESC
    LIMIT 1;
  END IF;

  IF v_cash_session IS NULL THEN
    RAISE EXCEPTION 'Abra o caixa antes de faturar o atendimento';
  END IF;

  PERFORM 1
  FROM public.cash_sessions
  WHERE id = v_cash_session AND tenant_id = p_tenant_id AND status = 'open';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'O caixa informado não está aberto';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.appointment_items
    WHERE appointment_id = p_appointment_id AND tenant_id = p_tenant_id
  ) THEN
    RAISE EXCEPTION 'Agendamento sem serviços';
  END IF;

  UPDATE public.store_settings
  SET next_receipt_number = next_receipt_number + 1
  WHERE tenant_id = p_tenant_id
  RETURNING next_receipt_number - 1 INTO v_receipt;

  IF v_receipt IS NULL THEN
    RAISE EXCEPTION 'Configurações da loja não encontradas';
  END IF;

  INSERT INTO public.sales (
    tenant_id, cash_session_id, seller_id, receipt_number, idempotency_key,
    customer_name, appointment_id
  ) VALUES (
    p_tenant_id, v_cash_session, auth.uid(), v_receipt, p_idempotency_key,
    v_appt.customer_name, p_appointment_id
  )
  RETURNING id INTO v_sale_id;

  FOR v_item IN
    SELECT ai.service_id, ai.professional_id, ai.price, ai.duration_min,
           s.name, s.cost, s.category_id
    FROM public.appointment_items ai
    JOIN public.services s ON s.id = ai.service_id AND s.tenant_id = p_tenant_id
    WHERE ai.appointment_id = p_appointment_id AND ai.tenant_id = p_tenant_id
    ORDER BY ai.line_no
  LOOP
    v_line := v_line + 1;

    INSERT INTO public.sale_items (
      tenant_id, sale_id, product_id, variant_id, product_name, sku, modality,
      quantity, unit_price, unit_cost, embedded_cost_amount, line_total,
      line_no, attributes, service_id, service_category_id, professional_id, appointment_id
    ) VALUES (
      p_tenant_id, v_sale_id, NULL, NULL, v_item.name, NULL, 'varejo',
      1, v_item.price, COALESCE(v_item.cost, 0), 0, v_item.price,
      v_line, '{}'::jsonb, v_item.service_id, v_item.category_id, v_item.professional_id, p_appointment_id
    );

    v_subtotal := v_subtotal + v_item.price;
    v_total_cost := v_total_cost + COALESCE(v_item.cost, 0);

  END LOOP;

  v_discount := ROUND(GREATEST(COALESCE(p_discount, 0), 0), 2);

  SELECT max_pdv_discount_pct INTO v_max_discount
  FROM public.store_settings
  WHERE tenant_id = p_tenant_id;

  IF v_discount > ROUND(v_subtotal * COALESCE(v_max_discount, 100) / 100, 2) + 0.01 THEN
    RAISE EXCEPTION 'Desconto acima do limite permitido';
  END IF;

  v_total := GREATEST(v_subtotal - v_discount, 0);
  v_factor := CASE WHEN v_subtotal > 0 THEN v_total / v_subtotal ELSE 1 END;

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
  SET subtotal = v_subtotal,
      discount = v_discount,
      total = v_total,
      total_cost = v_total_cost,
      embedded_costs = 0,
      net_profit = v_total - v_total_cost
  WHERE id = v_sale_id;

  -- Comissão por serviço: profissional x serviço > serviço > padrão da loja
  FOR v_item IN
    SELECT si.id AS sale_item_id, si.service_id, si.professional_id, si.line_total,
           si.unit_cost, p.member_user_id AS beneficiario, p.name AS professional_name
    FROM public.sale_items si
    JOIN public.professionals p ON p.id = si.professional_id AND p.tenant_id = p_tenant_id
    WHERE si.sale_id = v_sale_id AND si.service_id IS NOT NULL
  LOOP
    v_pct := NULL;

    SELECT ps.commission_pct INTO v_pct
    FROM public.professional_services ps
    WHERE ps.professional_id = v_item.professional_id
      AND ps.service_id = v_item.service_id
      AND ps.tenant_id = p_tenant_id
      AND ps.commission_pct IS NOT NULL;

    IF v_pct IS NULL THEN
      SELECT s.commission_pct INTO v_pct
      FROM public.services s
      WHERE s.id = v_item.service_id AND s.tenant_id = p_tenant_id;
    END IF;

    IF v_pct IS NULL THEN
      SELECT cr.percent INTO v_pct
      FROM public.commission_rules cr
      WHERE cr.tenant_id = p_tenant_id AND cr.active AND cr.scope = 'default'
      LIMIT 1;
    END IF;

    IF v_pct IS NOT NULL AND v_pct > 0 THEN
      v_base := ROUND(v_item.line_total * v_factor, 2);
      v_amount := ROUND(v_base * v_pct / 100, 2);

      INSERT INTO public.sale_commissions (
        tenant_id, sale_id, sale_item_id, seller_id, kind,
        base_amount, percent, amount, rule_scope, status,
        professional_id, professional_name
      ) VALUES (
        p_tenant_id, v_sale_id, v_item.sale_item_id,
        COALESCE(v_item.beneficiario, auth.uid()), 'sale',
        v_base, v_pct, v_amount, 'service', 'approved',
        v_item.professional_id, v_item.professional_name
      );

      v_commission_total := v_commission_total + v_amount;
    END IF;
  END LOOP;

  UPDATE public.appointments
  SET status = 'completed', completed_at = now(), total = v_subtotal, updated_at = now()
  WHERE id = p_appointment_id AND tenant_id = p_tenant_id;

  INSERT INTO public.appointment_status_log (
    tenant_id, appointment_id, from_status, to_status, reason, changed_by
  ) VALUES (
    p_tenant_id, p_appointment_id, v_appt.status, 'completed',
    'Faturado na venda ' || v_receipt, auth.uid()
  );

  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  VALUES (
    p_tenant_id, auth.uid(), 'appointment.checkout', 'sale', v_sale_id,
    jsonb_build_object('appointment', p_appointment_id, 'receipt', v_receipt,
                       'total', v_total, 'commission', v_commission_total)
  );

  RETURN jsonb_build_object(
    'sale_id', v_sale_id,
    'receipt_number', v_receipt,
    'total', v_total,
    'commission_total', v_commission_total
  );
END;
$$;

REVOKE ALL ON FUNCTION public.checkout_appointment(uuid, uuid, uuid, numeric, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.checkout_appointment(uuid, uuid, uuid, numeric, jsonb, text) TO authenticated;
