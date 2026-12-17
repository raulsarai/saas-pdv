-- 067 · Billing: planos, assinaturas, trial e limite de operadores
-- Base independente de gateway. O webhook de cobrança entra depois, chamando
-- aplicar_evento_assinatura com service_role.

CREATE TABLE IF NOT EXISTS public.plans (
  id text PRIMARY KEY,
  nome text NOT NULL,
  preco_mensal numeric(10,2) NOT NULL CHECK (preco_mensal >= 0),
  preco_anual_mensal numeric(10,2) NOT NULL CHECK (preco_anual_mensal >= 0),
  limite_operadores integer CHECK (limite_operadores IS NULL OR limite_operadores > 0),
  modulos text[] NOT NULL DEFAULT '{}',
  ativo boolean NOT NULL DEFAULT true,
  ordem integer NOT NULL DEFAULT 0
);

INSERT INTO public.plans (id, nome, preco_mensal, preco_anual_mensal, limite_operadores, modulos, ordem)
VALUES
  ('essencial', 'Essencial', 89.00, 71.00, 1,
   ARRAY['dashboard','pdv','caixa','clientes','produtos','categorias','relatorios','configuracoes','equipe','seguranca','papeis','auditoria'], 1),
  ('pro', 'Pro Multi-Canal', 149.00, 119.00, 3,
   ARRAY['dashboard','pdv','caixa','clientes','inativos','fidelidade','pedidos','agenda','servicos','profissionais','produtos','categorias','insumos','fornecedores','compras','perdas','promocoes','relatorios','reposicao','configuracoes','equipe','seguranca','whatsapp','pagamentos','papeis','auditoria'], 2),
  ('scale', 'Scale Equipe', 249.00, 199.00, NULL,
   ARRAY['dashboard','pdv','caixa','clientes','inativos','fidelidade','comissoes','pedidos','agenda','servicos','profissionais','produtos','categorias','insumos','fornecedores','compras','perdas','promocoes','relatorios','reposicao','configuracoes','equipe','seguranca','whatsapp','pagamentos','papeis','auditoria'], 3)
ON CONFLICT (id) DO UPDATE
SET nome = EXCLUDED.nome,
    preco_mensal = EXCLUDED.preco_mensal,
    preco_anual_mensal = EXCLUDED.preco_anual_mensal,
    limite_operadores = EXCLUDED.limite_operadores,
    modulos = EXCLUDED.modulos,
    ordem = EXCLUDED.ordem;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'subscription_status') THEN
    CREATE TYPE public.subscription_status AS ENUM ('trialing', 'active', 'past_due', 'canceled', 'exempt');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.subscriptions (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_id text NOT NULL REFERENCES public.plans(id),
  status public.subscription_status NOT NULL DEFAULT 'trialing',
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  gateway text,
  gateway_customer_id text,
  gateway_subscription_id text UNIQUE,
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON public.subscriptions (status, current_period_end);

-- Assinatura em teste para quem já existe e para quem entrar depois
INSERT INTO public.subscriptions (tenant_id, plan_id, status, trial_ends_at)
SELECT t.id, 'essencial', 'trialing', now() + interval '14 days'
FROM public.tenants t
WHERE NOT EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.tenant_id = t.id);

CREATE OR REPLACE FUNCTION public.criar_assinatura_trial()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.subscriptions (tenant_id, plan_id, status, trial_ends_at)
  VALUES (NEW.id, 'essencial', 'trialing', now() + interval '14 days')
  ON CONFLICT (tenant_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_criar_assinatura_trial ON public.tenants;
CREATE TRIGGER trg_criar_assinatura_trial
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.criar_assinatura_trial();

-- Limite de operadores do plano (null = ilimitado)
CREATE OR REPLACE FUNCTION public.limite_operadores(p_tenant_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.limite_operadores
  FROM public.subscriptions s
  JOIN public.plans p ON p.id = s.plan_id
  WHERE s.tenant_id = p_tenant_id;
$$;

CREATE OR REPLACE FUNCTION public.vagas_operadores(p_tenant_id uuid)
RETURNS TABLE (usados integer, limite integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    (SELECT count(*)::integer
       FROM public.tenant_members tm
      WHERE tm.tenant_id = p_tenant_id AND tm.role <> 'owner'),
    public.limite_operadores(p_tenant_id);
$$;

CREATE OR REPLACE FUNCTION public.assinatura_regular(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.subscriptions s
    WHERE s.tenant_id = p_tenant_id
      AND (
        s.status IN ('active', 'exempt')
        OR (s.status = 'trialing' AND s.trial_ends_at > now())
        OR (s.status = 'canceled' AND s.current_period_end > now())
      )
  );
$$;

-- Bloqueia convite acima do limite do plano
CREATE OR REPLACE FUNCTION public.validar_limite_operadores()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_limite integer;
  v_usados integer;
BEGIN
  IF NEW.role = 'owner' THEN
    RETURN NEW;
  END IF;

  SELECT limite INTO v_limite FROM public.vagas_operadores(NEW.tenant_id);
  SELECT usados INTO v_usados FROM public.vagas_operadores(NEW.tenant_id);

  IF v_limite IS NOT NULL AND v_usados >= v_limite THEN
    RAISE EXCEPTION 'Seu plano permite % operador(es). Faça upgrade para adicionar mais gente à equipe.', v_limite;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validar_limite_operadores ON public.tenant_members;
CREATE TRIGGER trg_validar_limite_operadores
  BEFORE INSERT ON public.tenant_members
  FOR EACH ROW EXECUTE FUNCTION public.validar_limite_operadores();

-- Leitura para a tela de assinatura (qualquer membro da loja)
CREATE OR REPLACE FUNCTION public.minha_assinatura(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_assinatura public.subscriptions;
  v_plano public.plans;
  v_usados integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Acesso negado ao tenant informado';
  END IF;

  SELECT * INTO v_assinatura FROM public.subscriptions WHERE tenant_id = p_tenant_id;
  SELECT * INTO v_plano FROM public.plans WHERE id = v_assinatura.plan_id;
  SELECT usados INTO v_usados FROM public.vagas_operadores(p_tenant_id);

  RETURN jsonb_build_object(
    'plano', jsonb_build_object(
      'id', v_plano.id,
      'nome', v_plano.nome,
      'precoMensal', v_plano.preco_mensal,
      'precoAnualMensal', v_plano.preco_anual_mensal,
      'limiteOperadores', v_plano.limite_operadores,
      'modulos', v_plano.modulos
    ),
    'status', v_assinatura.status,
    'trialFim', v_assinatura.trial_ends_at,
    'periodoFim', v_assinatura.current_period_end,
    'diasRestantes', CASE
      WHEN v_assinatura.status = 'trialing'
        THEN GREATEST(0, ceil(extract(epoch FROM (v_assinatura.trial_ends_at - now())) / 86400))::integer
      WHEN v_assinatura.current_period_end IS NOT NULL
        THEN GREATEST(0, ceil(extract(epoch FROM (v_assinatura.current_period_end - now())) / 86400))::integer
      ELSE NULL
    END,
    'regular', public.assinatura_regular(p_tenant_id),
    'operadoresUsados', v_usados,
    'operadoresLimite', v_plano.limite_operadores,
    'cancelamentoAgendado', v_assinatura.cancel_at_period_end
  );
END;
$$;

-- Entrada do webhook/gateway (somente service_role)
CREATE OR REPLACE FUNCTION public.aplicar_evento_assinatura(
  p_tenant_id uuid,
  p_status public.subscription_status,
  p_plan_id text DEFAULT NULL,
  p_periodo_fim timestamptz DEFAULT NULL,
  p_gateway text DEFAULT NULL,
  p_gateway_subscription_id text DEFAULT NULL,
  p_cancel_at_period_end boolean DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.subscriptions (
    tenant_id, plan_id, status, current_period_end,
    gateway, gateway_subscription_id, cancel_at_period_end
  )
  VALUES (
    p_tenant_id,
    COALESCE(p_plan_id, 'essencial'),
    p_status,
    p_periodo_fim,
    p_gateway,
    p_gateway_subscription_id,
    COALESCE(p_cancel_at_period_end, false)
  )
  ON CONFLICT (tenant_id) DO UPDATE
  SET plan_id = COALESCE(p_plan_id, public.subscriptions.plan_id),
      status = p_status,
      current_period_end = COALESCE(p_periodo_fim, public.subscriptions.current_period_end),
      gateway = COALESCE(p_gateway, public.subscriptions.gateway),
      gateway_subscription_id = COALESCE(p_gateway_subscription_id, public.subscriptions.gateway_subscription_id),
      cancel_at_period_end = COALESCE(p_cancel_at_period_end, public.subscriptions.cancel_at_period_end),
      updated_at = now();
END;
$$;

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS plans_leitura ON public.plans;
CREATE POLICY plans_leitura ON public.plans
  FOR SELECT USING (true);

DROP POLICY IF EXISTS subscriptions_leitura ON public.subscriptions;
CREATE POLICY subscriptions_leitura ON public.subscriptions
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

REVOKE ALL ON public.plans FROM anon, authenticated;
GRANT SELECT ON public.plans TO anon, authenticated;

REVOKE ALL ON FUNCTION public.aplicar_evento_assinatura(uuid, public.subscription_status, text, timestamptz, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aplicar_evento_assinatura(uuid, public.subscription_status, text, timestamptz, text, text, boolean) TO service_role;

REVOKE ALL ON FUNCTION public.minha_assinatura(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.minha_assinatura(uuid) TO authenticated;
