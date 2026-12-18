-- Etapa 1C: bloqueio de plano nas funções de leitura paga e de integrações.
-- Segura para reaplicar: create or replace.

-- 1) Resgate de cashback.
create or replace function public.resgatar_cashback(p_customer_id uuid, p_valor numeric, p_sale_id uuid, p_idempotency_key text)
returns numeric
language plpgsql
security definer
set search_path = ''
as $function$
DECLARE
  v_tenant uuid;
  v_saldo numeric;
BEGIN
  IF NOT public.is_tenant_admin((SELECT tenant_id FROM public.customers WHERE id = p_customer_id)) THEN
    RAISE EXCEPTION 'Permissão negada para resgatar cashback';
  END IF;

  SELECT tenant_id INTO v_tenant FROM public.customers WHERE id = p_customer_id;

  PERFORM public.exigir_recurso_db(v_tenant, 'pdv.cashback');

  IF p_valor IS NULL OR p_valor <= 0 THEN
    RAISE EXCEPTION 'Valor de resgate inválido';
  END IF;

  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) = 0 THEN
    RAISE EXCEPTION 'Chave de idempotência obrigatória';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.cashback_movimentos
    WHERE tenant_id = v_tenant AND idempotency_key = p_idempotency_key
  ) THEN
    RETURN public.saldo_cashback(p_customer_id);
  END IF;

  v_saldo := public.saldo_cashback(p_customer_id);

  IF p_valor > v_saldo THEN
    RAISE EXCEPTION 'Saldo insuficiente: disponível %', v_saldo;
  END IF;

  INSERT INTO public.cashback_movimentos (
    tenant_id, customer_id, sale_id, tipo, valor, descricao, idempotency_key
  ) VALUES (
    v_tenant, p_customer_id, p_sale_id, 'debito', p_valor,
    'Resgate de cashback', p_idempotency_key
  );

  RETURN v_saldo - p_valor;
END;
$function$;

-- 2) Clientes inativos.
create or replace function public.inactive_customers(p_tenant_id uuid, p_days integer default 60)
returns table(customer_id uuid, nome text, telefone text, ultima_visita timestamp with time zone, dias integer, opt_in boolean)
language plpgsql
stable
security definer
set search_path = ''
as $function$
BEGIN
  IF NOT public.pode_acessar_tenant(p_tenant_id) THEN
    RAISE EXCEPTION 'Acesso negado ao tenant informado';
  END IF;

  PERFORM public.exigir_recurso_db(p_tenant_id, 'cli.inativos');

  RETURN QUERY
  WITH ultimas AS (
    SELECT a.customer_id, max(a.starts_at) AS ultima
    FROM public.appointments a
    WHERE a.tenant_id = p_tenant_id
      AND a.status = 'completed'
      AND a.customer_id IS NOT NULL
    GROUP BY a.customer_id
  )
  SELECT c.id, c.name, COALESCE(c.phone, ''), u.ultima,
         EXTRACT(DAY FROM now() - u.ultima)::integer, c.whatsapp_opt_in
  FROM public.customers c
  JOIN ultimas u ON u.customer_id = c.id
  WHERE c.tenant_id = p_tenant_id
    AND c.active
    AND u.ultima <= now() - (GREATEST(p_days, 1) || ' days')::interval
  ORDER BY u.ultima;
END;
$function$;

-- 3) Sugestão de reposição.
create or replace function public.purchase_suggestions(p_tenant_id uuid, p_days integer default 90)
returns table(variant_id uuid, product_id uuid, produto text, sku text, atributos jsonb, estoque integer, minimo integer, vendidos bigint, media_diaria numeric, dias_restantes numeric, sugestao integer, fornecedor text, prazo integer)
language plpgsql
stable
security definer
set search_path = ''
as $function$
BEGIN
  IF NOT public.pode_acessar_tenant(p_tenant_id) THEN
    RAISE EXCEPTION 'Acesso negado ao tenant informado';
  END IF;

  PERFORM public.exigir_recurso_db(p_tenant_id, 'estoque.reposicao');

  RETURN QUERY
  WITH vendas AS (
    SELECT si.variant_id, sum(si.quantity)::bigint AS qtd
    FROM public.sale_items si
    JOIN public.sales s ON s.id = si.sale_id AND s.tenant_id = p_tenant_id
    WHERE si.tenant_id = p_tenant_id
      AND si.variant_id IS NOT NULL
      AND COALESCE(s.status, 'completed') <> 'canceled'
      AND s.canceled_at IS NULL
      AND s.created_at >= now() - (GREATEST(p_days, 1) || ' days')::interval
    GROUP BY si.variant_id
  ),
  base AS (
    SELECT
      pv.id AS variant_id,
      p.id AS product_id,
      p.name AS produto,
      pv.sku,
      pv.attributes AS atributos,
      pv.stock_quantity AS estoque,
      COALESCE(pv.min_stock, 5) AS minimo,
      COALESCE(v.qtd, 0) AS vendidos,
      ROUND(COALESCE(v.qtd, 0)::numeric / GREATEST(p_days, 1), 3) AS media_diaria,
      f.name AS fornecedor,
      COALESCE(f.lead_time_days, 7) AS prazo
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id AND p.tenant_id = p_tenant_id
    LEFT JOIN public.suppliers f ON f.id = p.supplier_id AND f.tenant_id = p_tenant_id
    LEFT JOIN vendas v ON v.variant_id = pv.id
    WHERE pv.tenant_id = p_tenant_id
  )
  SELECT
    b.variant_id, b.product_id, b.produto, b.sku, b.atributos,
    b.estoque, b.minimo, b.vendidos, b.media_diaria,
    CASE WHEN b.media_diaria > 0 THEN ROUND(b.estoque / b.media_diaria, 1) END,
    GREATEST(0, CEIL(b.media_diaria * (b.prazo + 7) + b.minimo - b.estoque))::integer,
    b.fornecedor, b.prazo
  FROM base b
  WHERE b.estoque <= b.minimo
     OR (b.media_diaria > 0 AND b.estoque / b.media_diaria <= b.prazo + 3)
  ORDER BY 11 DESC, 10 NULLS LAST;
END;
$function$;

-- 4) Auditoria.
create or replace function public.list_audit_logs(p_tenant_id uuid, p_limit integer default 200)
returns table(id uuid, action text, entity text, entity_id uuid, payload jsonb, created_at timestamp with time zone, user_email text)
language plpgsql
security definer
set search_path = ''
as $function$
BEGIN
  IF NOT public.pode_acessar_tenant(p_tenant_id) THEN
    RAISE EXCEPTION 'Acesso negado ao tenant informado';
  END IF;

  PERFORM public.exigir_recurso_db(p_tenant_id, 'equipe.auditoria');

  RETURN QUERY
  SELECT
    a.id, a.action, a.entity, a.entity_id, a.payload, a.created_at, u.email::text
  FROM public.audit_logs a
  LEFT JOIN auth.users u ON u.id = a.user_id
  WHERE a.tenant_id = p_tenant_id
  ORDER BY a.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 200), 1), 500);
END;
$function$;

-- 5) Métricas de CRM (marketing).
create or replace function public.metricas_crm()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
DECLARE
  v_tenant uuid;
BEGIN
  SELECT public.user_tenant_ids() INTO v_tenant;

  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  PERFORM public.exigir_recurso_db(v_tenant, 'cli.marketing');

  RETURN (
  WITH base AS (
    SELECT c.*
    FROM public.customers c
    WHERE c.tenant_id IN (SELECT public.user_tenant_ids())
      AND c.active
  ),
  vendas AS (
    SELECT s.*
    FROM public.sales s
    WHERE s.tenant_id IN (SELECT public.user_tenant_ids())
      AND s.status = 'completed'
  )
  SELECT jsonb_build_object(
    'clientes', (SELECT COUNT(*) FROM base),
    'opt_in', (SELECT COUNT(*) FROM base WHERE marketing_opt_in),
    'aniversariantes', (
      SELECT COUNT(*) FROM base
      WHERE birth_date IS NOT NULL
        AND EXTRACT(MONTH FROM birth_date) = EXTRACT(MONTH FROM current_date)
    ),
    'inativos', (
      SELECT COUNT(*) FROM base c
      WHERE NOT EXISTS (
        SELECT 1 FROM vendas v
        WHERE v.customer_id = c.id
          AND v.created_at >= current_date - interval '90 days'
      )
    ),
    'receita_30', (
      SELECT COALESCE(SUM(total), 0) FROM vendas
      WHERE created_at >= current_date - interval '30 days'
    ),
    'ticket_30', (
      SELECT COALESCE(ROUND(AVG(total), 2), 0) FROM vendas
      WHERE created_at >= current_date - interval '30 days'
    )
  ));
END;
$function$;

-- 6) Fila de campanhas: só gera para lojas com marketing liberado.
create or replace function public.gerar_fila_campanhas()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
DECLARE
  v_automacao record;
  v_total integer := 0;
  v_inseridos integer;
BEGIN
  FOR v_automacao IN
    SELECT * FROM public.campaign_automations
    WHERE ativo
      AND tenant_id IN (SELECT public.user_tenant_ids())
      AND public.libera_recurso_db(tenant_id, 'cli.marketing')
  LOOP
    INSERT INTO public.campaign_queue (tenant_id, customer_id, tipo, mensagem, scheduled_for)
    SELECT
      v_automacao.tenant_id,
      c.id,
      v_automacao.tipo,
      v_automacao.mensagem,
      current_date
    FROM public.customers c
    WHERE c.tenant_id = v_automacao.tenant_id
      AND c.active
      AND c.marketing_opt_in
      AND c.phone IS NOT NULL
      AND (
        (v_automacao.tipo = 'aniversario'
          AND c.birth_date IS NOT NULL
          AND EXTRACT(MONTH FROM c.birth_date) = EXTRACT(MONTH FROM current_date)
          AND EXTRACT(DAY FROM c.birth_date) = EXTRACT(DAY FROM current_date))
        OR
        (v_automacao.tipo = 'inativo'
          AND NOT EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.customer_id = c.id AND s.status = 'completed'
              AND s.created_at >= current_date - (v_automacao.dias || ' days')::interval))
        OR
        (v_automacao.tipo = 'primeira_compra'
          AND NOT EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.customer_id = c.id AND s.status = 'completed')
          AND c.created_at <= current_date - (v_automacao.dias || ' days')::interval)
      )
    ON CONFLICT (tenant_id, customer_id, tipo, scheduled_for) DO NOTHING;

    GET DIAGNOSTICS v_inseridos = ROW_COUNT;
    v_total := v_total + v_inseridos;
  END LOOP;

  RETURN v_total;
END;
$function$;

-- 7) Google Agenda.
create or replace function public.save_calendar_connection(p_tenant_id uuid, p_professional_id uuid, p_google_sub text, p_google_email text, p_calendar_id text, p_refresh_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
DECLARE
  v_id uuid;
  v_secret uuid;
  v_nome text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role IN ('owner', 'manager')
  ) THEN
    RAISE EXCEPTION 'Permissão negada.';
  END IF;

  PERFORM public.exigir_recurso_db(p_tenant_id, 'integ.google_agenda');

  IF NOT EXISTS (
    SELECT 1 FROM public.professionals
    WHERE id = p_professional_id AND tenant_id = p_tenant_id
  ) THEN
    RAISE EXCEPTION 'Profissional não encontrado nesta loja.';
  END IF;

  SELECT id, refresh_token_id INTO v_id, v_secret
  FROM public.calendar_connections
  WHERE tenant_id = p_tenant_id AND professional_id = p_professional_id;

  IF v_id IS NULL THEN
    INSERT INTO public.calendar_connections
      (tenant_id, professional_id, google_sub, google_email, calendar_id)
    VALUES
      (p_tenant_id, p_professional_id, p_google_sub, p_google_email, COALESCE(NULLIF(p_calendar_id, ''), 'primary'))
    RETURNING id INTO v_id;
  END IF;

  IF p_refresh_token IS NOT NULL AND p_refresh_token <> '' THEN
    v_nome := 'google-calendar:' || v_id::text;

    IF v_secret IS NULL THEN
      v_secret := vault.create_secret(p_refresh_token, v_nome, 'Refresh token do Google Agenda');
    ELSE
      PERFORM vault.update_secret(v_secret, p_refresh_token, v_nome, 'Refresh token do Google Agenda');
    END IF;
  END IF;

  UPDATE public.calendar_connections
  SET google_sub = p_google_sub,
      google_email = p_google_email,
      calendar_id = COALESCE(NULLIF(p_calendar_id, ''), calendar_id),
      refresh_token_id = COALESCE(v_secret, refresh_token_id),
      active = true,
      last_error = NULL,
      updated_at = now()
  WHERE id = v_id;

  RETURN v_id;
END;
$function$;

create or replace function public.delete_calendar_connection(p_connection_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
DECLARE
  v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM public.calendar_connections WHERE id = p_connection_id;

  IF v_tenant IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = v_tenant AND user_id = auth.uid() AND role IN ('owner', 'manager')
  ) THEN
    RAISE EXCEPTION 'Permissão negada.';
  END IF;

  PERFORM public.exigir_recurso_db(v_tenant, 'integ.google_agenda');

  DELETE FROM public.calendar_connections WHERE id = p_connection_id;
END;
$function$;

-- 8) WhatsApp.
create or replace function public.save_whatsapp_settings(p_tenant_id uuid, p_base_url text, p_instance text, p_api_key text, p_enabled boolean, p_reminders boolean, p_waitlist boolean, p_inactive_days integer, p_daily_limit integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
DECLARE
  v_id uuid;
  v_secret uuid;
  v_nome text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role IN ('owner', 'manager')
  ) THEN
    RAISE EXCEPTION 'Permissão negada.';
  END IF;

  PERFORM public.exigir_recurso_db(p_tenant_id, 'integ.whatsapp');

  IF p_inactive_days NOT IN (30, 60, 90) THEN
    RAISE EXCEPTION 'Janela de inativos deve ser 30, 60 ou 90 dias.';
  END IF;

  SELECT id, api_key_id INTO v_id, v_secret
  FROM public.whatsapp_settings WHERE tenant_id = p_tenant_id;

  IF v_id IS NULL THEN
    INSERT INTO public.whatsapp_settings (tenant_id) VALUES (p_tenant_id)
    RETURNING id INTO v_id;
  END IF;

  IF p_api_key IS NOT NULL AND p_api_key <> '' THEN
    v_nome := 'whatsapp:' || v_id::text;

    IF v_secret IS NULL THEN
      v_secret := vault.create_secret(p_api_key, v_nome, 'API key da Evolution');
    ELSE
      PERFORM vault.update_secret(v_secret, p_api_key, v_nome, 'API key da Evolution');
    END IF;
  END IF;

  UPDATE public.whatsapp_settings
  SET base_url = p_base_url,
      instance = p_instance,
      api_key_id = COALESCE(v_secret, api_key_id),
      enabled = p_enabled,
      reminders_enabled = p_reminders,
      waitlist_enabled = p_waitlist,
      inactive_days = p_inactive_days,
      daily_limit = p_daily_limit,
      updated_at = now()
  WHERE id = v_id;

  RETURN v_id;
END;
$function$;

-- 9) Pagamentos online.
create or replace function public.save_payment_gateway(p_tenant_id uuid, p_provider text, p_label text, p_environment text, p_enabled boolean, p_deposit_pct numeric, p_credentials jsonb default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
DECLARE
  v_id uuid;
  v_secret uuid;
  v_nome text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Permissão negada: apenas o proprietário configura gateways.';
  END IF;

  PERFORM public.exigir_recurso_db(p_tenant_id, 'integ.pagamentos');

  IF p_provider NOT IN ('mercado_pago', 'stripe', 'asaas', 'pagseguro', 'manual') THEN
    RAISE EXCEPTION 'Provedor não suportado.';
  END IF;

  SELECT id, credentials_id INTO v_id, v_secret
  FROM public.payment_gateway_settings
  WHERE tenant_id = p_tenant_id AND provider = p_provider AND label = p_label;

  IF v_id IS NULL THEN
    INSERT INTO public.payment_gateway_settings
      (tenant_id, provider, label, environment, enabled, deposit_pct)
    VALUES
      (p_tenant_id, p_provider, p_label, p_environment, p_enabled, p_deposit_pct)
    RETURNING id INTO v_id;
  END IF;

  IF p_credentials IS NOT NULL AND p_credentials <> '{}'::jsonb THEN
    v_nome := 'gateway:' || p_provider || ':' || v_id::text;

    IF v_secret IS NULL THEN
      v_secret := vault.create_secret(p_credentials::text, v_nome, 'Credenciais do gateway');
    ELSE
      PERFORM vault.update_secret(v_secret, p_credentials::text, v_nome, 'Credenciais do gateway');
    END IF;
  END IF;

  UPDATE public.payment_gateway_settings
  SET environment = p_environment,
      enabled = p_enabled,
      deposit_pct = p_deposit_pct,
      credentials_id = COALESCE(v_secret, credentials_id),
      updated_at = now()
  WHERE id = v_id;

  RETURN v_id;
END;
$function$;

-- 10) Pagamento de comissões: checagem explícita além do gatilho.
create or replace function public.pay_commissions(p_tenant_id uuid, p_seller_id uuid, p_until date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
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

  PERFORM public.exigir_recurso_db(p_tenant_id, 'comissoes.modulo');

  PERFORM 1
  FROM public.sale_commissions sc
  WHERE sc.tenant_id = p_tenant_id
    AND sc.seller_id = p_seller_id
    AND sc.professional_id IS NULL
    AND sc.status = 'approved'
    AND sc.payout_id IS NULL
    AND (sc.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= p_until
  FOR UPDATE;

  SELECT COALESCE(SUM(sc.amount), 0)
  INTO v_total
  FROM public.sale_commissions sc
  WHERE sc.tenant_id = p_tenant_id
    AND sc.seller_id = p_seller_id
    AND sc.professional_id IS NULL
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
    AND sc.professional_id IS NULL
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
$function$;
