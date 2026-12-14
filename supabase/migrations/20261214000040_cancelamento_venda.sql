-- Cancelamento de venda: permissões por papel, senha, motivo e reversão completa

ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS canceled_at timestamptz,
  ADD COLUMN IF NOT EXISTS canceled_by uuid,
  ADD COLUMN IF NOT EXISTS canceled_by_email text,
  ADD COLUMN IF NOT EXISTS canceled_by_role text,
  ADD COLUMN IF NOT EXISTS cancel_reason text;

CREATE INDEX IF NOT EXISTS idx_sales_tenant_canceled
  ON public.sales (tenant_id, canceled_at DESC)
  WHERE status = 'canceled';

-- O estorno do cashback agora é feito dentro de cancel_sale
DROP TRIGGER IF EXISTS trg_estornar_cashback ON public.sales;

-- Confere a senha do próprio usuário logado, dentro do banco
CREATE OR REPLACE FUNCTION public.verify_own_password(p_password text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_schema text;
  v_ok boolean;
BEGIN
  IF p_password IS NULL OR p_password = '' OR auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  SELECT n.nspname INTO v_schema
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE p.proname = 'crypt' AND n.nspname IN ('extensions', 'public')
  ORDER BY (n.nspname = 'extensions') DESC
  LIMIT 1;

  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Verificação de senha indisponível';
  END IF;

  EXECUTE format(
    'SELECT EXISTS (SELECT 1 FROM auth.users WHERE id = $1 AND encrypted_password = %I.crypt($2, encrypted_password))',
    v_schema
  ) INTO v_ok USING auth.uid(), p_password;

  RETURN COALESCE(v_ok, false);
END;
$$;

REVOKE ALL ON FUNCTION public.verify_own_password(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_own_password(text) TO authenticated;

DROP FUNCTION IF EXISTS public.cancel_sale(uuid, uuid, text);

CREATE OR REPLACE FUNCTION public.cancel_sale(
  p_tenant_id uuid,
  p_sale_id uuid,
  p_reason text,
  p_password text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role public.member_role;
  v_permitido boolean;
  v_sale record;
  v_email text;
  v_estorno_pagto numeric := 0;
  v_estorno_credito numeric := 0;
  v_sessao_fechada boolean := false;
  v_itens integer;
BEGIN
  SELECT role INTO v_role
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = auth.uid();

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Permissão negada';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'Informe o motivo do cancelamento';
  END IF;

  IF v_role = 'manager' THEN
    SELECT COALESCE((app_config->'comercial'->>'gerentePodeCancelarVenda')::boolean, true)
    INTO v_permitido
    FROM public.store_settings
    WHERE tenant_id = p_tenant_id;

    IF NOT COALESCE(v_permitido, true) THEN
      RAISE EXCEPTION 'Permissão negada';
    END IF;
  ELSIF v_role = 'cashier' THEN
    SELECT COALESCE((app_config->'comercial'->>'funcionarioPodeCancelarVenda')::boolean, false)
    INTO v_permitido
    FROM public.store_settings
    WHERE tenant_id = p_tenant_id;

    IF NOT COALESCE(v_permitido, false) THEN
      RAISE EXCEPTION 'Permissão negada';
    END IF;
  END IF;

  IF v_role <> 'owner' AND NOT public.verify_own_password(p_password) THEN
    RAISE EXCEPTION 'Senha incorreta';
  END IF;

  SELECT s.id, s.status, s.receipt_number, s.total, s.total_cost, s.customer_id,
         s.cashback_refunded, s.cash_session_id
  INTO v_sale
  FROM public.sales s
  WHERE s.id = p_sale_id AND s.tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Venda não encontrada';
  END IF;

  IF v_sale.status = 'canceled' THEN
    RETURN;
  END IF;

  -- Estoque dos itens comuns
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

  -- Estoque dos componentes de kits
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

  SELECT email::text INTO v_email FROM auth.users WHERE id = auth.uid();

  UPDATE public.sales
  SET status = 'canceled',
      canceled_at = now(),
      canceled_by = auth.uid(),
      canceled_by_email = v_email,
      canceled_by_role = v_role::text,
      cancel_reason = left(trim(p_reason), 300)
  WHERE id = p_sale_id;

  -- Comissões: cancela as pendentes e estorna as já pagas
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

  -- Cashback usado como pagamento volta para o cliente
  SELECT COALESCE(SUM(amount), 0) INTO v_estorno_pagto
  FROM public.sale_payments
  WHERE sale_id = p_sale_id
    AND lower(method) IN ('cashback', 'credito', 'crédito');

  IF v_estorno_pagto > 0 AND v_sale.customer_id IS NOT NULL AND NOT COALESCE(v_sale.cashback_refunded, false) THEN
    UPDATE public.customers
    SET cashback_balance = cashback_balance + v_estorno_pagto
    WHERE id = v_sale.customer_id;

    UPDATE public.sales SET cashback_refunded = true WHERE id = p_sale_id;
  ELSE
    v_estorno_pagto := 0;
  END IF;

  -- Cashback ganho nesta venda é estornado
  SELECT COALESCE(SUM(valor), 0) INTO v_estorno_credito
  FROM public.cashback_movimentos
  WHERE sale_id = p_sale_id AND tipo = 'credito';

  IF v_estorno_credito > 0 THEN
    INSERT INTO public.cashback_movimentos (
      tenant_id, customer_id, sale_id, tipo, valor, descricao, idempotency_key
    )
    SELECT
      tenant_id, customer_id, sale_id, 'debito', SUM(valor),
      'Estorno do cashback da venda cancelada',
      'cancel:' || p_sale_id::text
    FROM public.cashback_movimentos
    WHERE sale_id = p_sale_id AND tipo = 'credito'
    GROUP BY tenant_id, customer_id, sale_id
    ON CONFLICT (tenant_id, idempotency_key) DO NOTHING;
  END IF;

  IF v_sale.cash_session_id IS NOT NULL THEN
    SELECT (status = 'closed') INTO v_sessao_fechada
    FROM public.cash_sessions
    WHERE id = v_sale.cash_session_id;
  END IF;

  SELECT COUNT(*) INTO v_itens FROM public.sale_items WHERE sale_id = p_sale_id;

  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  VALUES (
    p_tenant_id, auth.uid(), 'sale.cancel', 'sale', p_sale_id,
    jsonb_build_object(
      'reason', left(trim(p_reason), 300),
      'role', v_role::text,
      'receipt', v_sale.receipt_number,
      'total', v_sale.total,
      'cost', v_sale.total_cost,
      'items', v_itens,
      'authorized_with_password', v_role <> 'owner',
      'cashback_returned', v_estorno_pagto,
      'cashback_reversed', v_estorno_credito,
      'cash_session_closed', COALESCE(v_sessao_fechada, false)
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_sale(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_sale(uuid, uuid, text, text) TO authenticated;
