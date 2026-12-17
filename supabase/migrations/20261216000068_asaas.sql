-- 068 · Integração Asaas: eventos idempotentes, cliente e ciclo da assinatura

ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS cycle text NOT NULL DEFAULT 'MONTHLY'
    CHECK (cycle IN ('MONTHLY', 'YEARLY')),
  ADD COLUMN IF NOT EXISTS pending_plan_id text REFERENCES public.plans(id);

CREATE TABLE IF NOT EXISTS public.billing_customers (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  asaas_customer_id text NOT NULL UNIQUE,
  cpf_cnpj text NOT NULL,
  nome text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.billing_events (
  id text PRIMARY KEY,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  event text NOT NULL,
  payload jsonb NOT NULL,
  recebido_em timestamptz NOT NULL DEFAULT now(),
  processado_em timestamptz
);

CREATE INDEX IF NOT EXISTS idx_billing_events_event ON public.billing_events (event, recebido_em DESC);

ALTER TABLE public.billing_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;

-- Sem policies: apenas service_role acessa estas tabelas.

CREATE OR REPLACE FUNCTION public.registrar_evento_billing(
  p_id text,
  p_event text,
  p_payload jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.billing_events (id, event, payload)
  VALUES (p_id, p_event, p_payload)
  ON CONFLICT (id) DO NOTHING;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_evento_billing(text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_evento_billing(text, text, jsonb) TO service_role;
