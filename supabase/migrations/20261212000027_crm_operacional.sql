-- CRM operacional: fila de envios, automações e opt-out

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS unsubscribe_token uuid NOT NULL DEFAULT gen_random_uuid();

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_unsubscribe
  ON public.customers (unsubscribe_token);

CREATE TABLE IF NOT EXISTS public.campaign_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  mensagem text NOT NULL,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'enviado', 'erro', 'cancelado')),
  scheduled_for date NOT NULL DEFAULT current_date,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_campaign_queue_dia UNIQUE (tenant_id, customer_id, tipo, scheduled_for)
);

CREATE INDEX IF NOT EXISTS idx_campaign_queue_status
  ON public.campaign_queue (tenant_id, status, scheduled_for);

ALTER TABLE public.campaign_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS campaign_queue_all ON public.campaign_queue;
CREATE POLICY campaign_queue_all ON public.campaign_queue
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

CREATE OR REPLACE FUNCTION public.gerar_fila_campanhas()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_automacao record;
  v_total integer := 0;
  v_inseridos integer;
BEGIN
  FOR v_automacao IN
    SELECT * FROM public.campaign_automations
    WHERE ativo
      AND tenant_id IN (SELECT public.user_tenant_ids())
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
$$;

CREATE OR REPLACE FUNCTION public.marcar_envio(
  p_queue_id uuid,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM public.campaign_queue WHERE id = p_queue_id;

  IF v_tenant IS NULL OR NOT public.is_tenant_admin(v_tenant) THEN
    RAISE EXCEPTION 'Permissão negada';
  END IF;

  IF p_status NOT IN ('enviado', 'erro', 'cancelado') THEN
    RAISE EXCEPTION 'Status inválido';
  END IF;

  UPDATE public.campaign_queue
  SET status = p_status,
      sent_at = CASE WHEN p_status = 'enviado' THEN now() ELSE sent_at END
  WHERE id = p_queue_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.descadastrar_campanha(p_token uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  UPDATE public.customers
  SET marketing_opt_in = false,
      marketing_opt_out_at = now()
  WHERE unsubscribe_token = p_token
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.campaign_queue
  SET status = 'cancelado'
  WHERE customer_id = v_id AND status = 'pendente';

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.metricas_campanhas()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'pendentes', (SELECT COUNT(*) FROM public.campaign_queue
                  WHERE tenant_id IN (SELECT public.user_tenant_ids()) AND status = 'pendente'),
    'enviados', (SELECT COUNT(*) FROM public.campaign_queue
                 WHERE tenant_id IN (SELECT public.user_tenant_ids()) AND status = 'enviado'),
    'receita', (
      SELECT COALESCE(SUM(s.total), 0)
      FROM public.sales s
      WHERE s.status = 'completed'
        AND EXISTS (
          SELECT 1 FROM public.campaign_queue q
          WHERE q.customer_id = s.customer_id
            AND q.status = 'enviado'
            AND q.sent_at IS NOT NULL
            AND s.created_at BETWEEN q.sent_at AND q.sent_at + interval '7 days'
        )
    )
  );
$$;

REVOKE ALL ON FUNCTION public.gerar_fila_campanhas() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.marcar_envio(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.metricas_campanhas() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.descadastrar_campanha(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gerar_fila_campanhas() TO authenticated;
GRANT EXECUTE ON FUNCTION public.marcar_envio(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.metricas_campanhas() TO authenticated;
GRANT EXECUTE ON FUNCTION public.descadastrar_campanha(uuid) TO anon, authenticated;
