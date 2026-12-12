-- CRM fechamento: vínculo por ID, consentimento, automações e métricas

-- 1) Vínculo real entre venda e cliente
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL;

UPDATE public.sales s
SET customer_id = c.id
FROM public.customers c
WHERE s.customer_id IS NULL
  AND s.tenant_id = c.tenant_id
  AND s.customer_name IS NOT NULL
  AND lower(trim(s.customer_name)) = lower(trim(c.name));

CREATE INDEX IF NOT EXISTS idx_sales_customer
  ON public.sales (customer_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.vincular_cliente_da_venda()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.customer_id IS NULL AND NEW.customer_name IS NOT NULL THEN
    SELECT id INTO NEW.customer_id
    FROM public.customers
    WHERE tenant_id = NEW.tenant_id
      AND lower(trim(name)) = lower(trim(NEW.customer_name))
    LIMIT 1;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vincular_cliente ON public.sales;
CREATE TRIGGER trg_vincular_cliente
  BEFORE INSERT ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.vincular_cliente_da_venda();

-- 2) Consentimento de marketing
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS marketing_opt_in boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS marketing_opt_in_at timestamptz,
  ADD COLUMN IF NOT EXISTS marketing_opt_out_at timestamptz;

CREATE OR REPLACE FUNCTION public.registrar_consentimento(
  p_customer_id uuid,
  p_aceite boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM public.customers WHERE id = p_customer_id;

  IF v_tenant IS NULL OR NOT public.is_tenant_admin(v_tenant) THEN
    RAISE EXCEPTION 'Permissão negada para alterar consentimento';
  END IF;

  UPDATE public.customers
  SET marketing_opt_in = p_aceite,
      marketing_opt_in_at = CASE WHEN p_aceite THEN now() ELSE marketing_opt_in_at END,
      marketing_opt_out_at = CASE WHEN p_aceite THEN NULL ELSE now() END
  WHERE id = p_customer_id;

  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  VALUES (v_tenant, auth.uid(), 'customer.consent', 'customer', p_customer_id,
          jsonb_build_object('opt_in', p_aceite));
END;
$$;

-- 4) Automações de campanha
CREATE TABLE IF NOT EXISTS public.campaign_automations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('aniversario', 'inativo', 'primeira_compra')),
  ativo boolean NOT NULL DEFAULT false,
  dias integer NOT NULL DEFAULT 90,
  mensagem text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_automacao_tipo UNIQUE (tenant_id, tipo)
);

ALTER TABLE public.campaign_automations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS campaign_automations_all ON public.campaign_automations;
CREATE POLICY campaign_automations_all ON public.campaign_automations
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

-- 4) Métricas do CRM
CREATE OR REPLACE FUNCTION public.metricas_crm()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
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
  );
$$;

CREATE OR REPLACE FUNCTION public.publico_campanha(p_publico text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_resultado jsonb;
BEGIN
  SELECT COALESCE(jsonb_agg(item ORDER BY item->>'nome'), '[]'::jsonb)
  INTO v_resultado
  FROM (
    SELECT jsonb_build_object(
      'id', c.id,
      'nome', c.name,
      'telefone', c.phone,
      'ultima', (
        SELECT MAX(s.created_at) FROM public.sales s
        WHERE s.customer_id = c.id AND s.status = 'completed'
      )
    ) AS item
    FROM public.customers c
    WHERE c.active
      AND c.tenant_id IN (SELECT public.user_tenant_ids())
      AND c.marketing_opt_in
      AND (
        p_publico = 'todos'
        OR (p_publico = 'aniversariantes' AND c.birth_date IS NOT NULL
            AND EXTRACT(MONTH FROM c.birth_date) = EXTRACT(MONTH FROM current_date))
        OR (p_publico = 'inativos' AND NOT EXISTS (
              SELECT 1 FROM public.sales s
              WHERE s.customer_id = c.id
                AND s.status = 'completed'
                AND s.created_at >= current_date - interval '90 days'))
        OR (p_publico = 'top' AND EXISTS (
              SELECT 1 FROM public.sales s
              WHERE s.customer_id = c.id
                AND s.status = 'completed'
                AND s.created_at >= current_date - interval '90 days'))
      )
  ) lista;

  RETURN v_resultado;
END;
$$;

-- Histórico e cashback passam a usar o vínculo por ID
CREATE OR REPLACE FUNCTION public.historico_cliente(
  p_customer_id uuid,
  p_limit integer DEFAULT 20
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cliente record;
  v_vendas jsonb;
  v_resumo jsonb;
BEGIN
  SELECT id, tenant_id, name INTO v_cliente
  FROM public.customers
  WHERE id = p_customer_id
    AND tenant_id IN (SELECT public.user_tenant_ids());

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cliente não encontrado';
  END IF;

  SELECT COALESCE(jsonb_agg(item ORDER BY item->>'data' DESC), '[]'::jsonb)
  INTO v_vendas
  FROM (
    SELECT jsonb_build_object(
      'id', s.id,
      'numero', s.receipt_number,
      'data', s.created_at,
      'total', s.total,
      'status', s.status,
      'itens', (SELECT COALESCE(jsonb_agg(si.product_name), '[]'::jsonb)
                FROM public.sale_items si WHERE si.sale_id = s.id)
    ) AS item
    FROM public.sales s
    WHERE s.tenant_id = v_cliente.tenant_id
      AND (s.customer_id = v_cliente.id
           OR (s.customer_id IS NULL AND lower(trim(s.customer_name)) = lower(trim(v_cliente.name))))
    ORDER BY s.created_at DESC
    LIMIT GREATEST(COALESCE(p_limit, 20), 1)
  ) lista;

  SELECT jsonb_build_object(
    'compras', COUNT(*),
    'total', COALESCE(SUM(total), 0),
    'ticket', COALESCE(ROUND(AVG(total), 2), 0),
    'ultima', MAX(created_at)
  )
  INTO v_resumo
  FROM public.sales
  WHERE tenant_id = v_cliente.tenant_id
    AND customer_id = v_cliente.id
    AND status = 'completed';

  RETURN jsonb_build_object('cliente', v_cliente.name, 'resumo', v_resumo, 'vendas', v_vendas);
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_consentimento(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_consentimento(uuid, boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.metricas_crm() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.metricas_crm() TO authenticated;
