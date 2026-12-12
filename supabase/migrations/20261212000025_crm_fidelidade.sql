-- CRM parte 2: cashback/fidelidade e campanhas

CREATE TABLE IF NOT EXISTS public.loyalty_settings (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  percentual numeric(5,2) NOT NULL DEFAULT 5 CHECK (percentual >= 0 AND percentual <= 30),
  validade_dias integer NOT NULL DEFAULT 60 CHECK (validade_dias BETWEEN 1 AND 730),
  minimo_resgate numeric(12,2) NOT NULL DEFAULT 5,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.loyalty_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS loyalty_settings_select ON public.loyalty_settings;
DROP POLICY IF EXISTS loyalty_settings_write ON public.loyalty_settings;

CREATE POLICY loyalty_settings_select ON public.loyalty_settings
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY loyalty_settings_write ON public.loyalty_settings
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

CREATE TABLE IF NOT EXISTS public.cashback_movimentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  sale_id uuid REFERENCES public.sales(id) ON DELETE SET NULL,
  tipo text NOT NULL CHECK (tipo IN ('credito', 'debito', 'expiracao')),
  valor numeric(12,2) NOT NULL CHECK (valor > 0),
  validade date,
  descricao text,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_cashback_idempotencia UNIQUE (tenant_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_cashback_cliente
  ON public.cashback_movimentos (customer_id, created_at DESC);

ALTER TABLE public.cashback_movimentos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cashback_select ON public.cashback_movimentos;
CREATE POLICY cashback_select ON public.cashback_movimentos
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

CREATE OR REPLACE FUNCTION public.saldo_cashback(p_customer_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(SUM(
    CASE
      WHEN tipo = 'credito' AND (validade IS NULL OR validade >= current_date) THEN valor
      WHEN tipo = 'credito' THEN 0
      ELSE -valor
    END
  ), 0)
  FROM public.cashback_movimentos
  WHERE customer_id = p_customer_id
    AND tenant_id IN (SELECT public.user_tenant_ids());
$$;

CREATE OR REPLACE FUNCTION public.creditar_cashback_da_venda()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_config record;
  v_cliente uuid;
  v_valor numeric(12,2);
BEGIN
  SELECT * INTO v_config
  FROM public.loyalty_settings
  WHERE tenant_id = NEW.tenant_id AND enabled;

  IF NOT FOUND OR NEW.customer_name IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT id INTO v_cliente
  FROM public.customers
  WHERE tenant_id = NEW.tenant_id
    AND lower(trim(name)) = lower(trim(NEW.customer_name))
  LIMIT 1;

  IF v_cliente IS NULL THEN
    RETURN NEW;
  END IF;

  v_valor := ROUND(NEW.total * v_config.percentual / 100, 2);

  IF v_valor <= 0 THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.cashback_movimentos (
    tenant_id, customer_id, sale_id, tipo, valor, validade, descricao, idempotency_key
  ) VALUES (
    NEW.tenant_id, v_cliente, NEW.id, 'credito', v_valor,
    current_date + v_config.validade_dias,
    'Cashback da venda ' || NEW.receipt_number,
    'venda:' || NEW.id::text
  )
  ON CONFLICT (tenant_id, idempotency_key) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cashback_venda ON public.sales;
CREATE TRIGGER trg_cashback_venda
  AFTER INSERT ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.creditar_cashback_da_venda();

CREATE OR REPLACE FUNCTION public.resgatar_cashback(
  p_customer_id uuid,
  p_valor numeric,
  p_sale_id uuid,
  p_idempotency_key text
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid;
  v_saldo numeric;
BEGIN
  IF NOT public.is_tenant_admin((SELECT tenant_id FROM public.customers WHERE id = p_customer_id)) THEN
    RAISE EXCEPTION 'Permissão negada para resgatar cashback';
  END IF;

  SELECT tenant_id INTO v_tenant FROM public.customers WHERE id = p_customer_id;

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
$$;

CREATE TABLE IF NOT EXISTS public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome text NOT NULL,
  mensagem text NOT NULL,
  publico text NOT NULL CHECK (publico IN ('todos', 'aniversariantes', 'inativos', 'top')),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS campaigns_all ON public.campaigns;
CREATE POLICY campaigns_all ON public.campaigns
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

CREATE OR REPLACE FUNCTION public.publico_campanha(p_publico text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_resultado jsonb;
BEGIN
  SELECT COALESCE(jsonb_agg(item), '[]'::jsonb)
  INTO v_resultado
  FROM (
    SELECT jsonb_build_object(
      'id', c.id,
      'nome', c.name,
      'telefone', c.phone,
      'ultima', ultima
    ) AS item
    FROM (
      SELECT c.*, MAX(s.created_at) AS ultima
      FROM public.customers c
      LEFT JOIN public.sales s
        ON s.tenant_id = c.tenant_id
       AND lower(trim(s.customer_name)) = lower(trim(c.name))
       AND s.status = 'completed'
      WHERE c.active
        AND c.tenant_id IN (SELECT public.user_tenant_ids())
      GROUP BY c.id
    ) c
    WHERE
      (p_publico = 'todos')
      OR (p_publico = 'aniversariantes' AND c.birth_date IS NOT NULL
          AND EXTRACT(MONTH FROM c.birth_date) = EXTRACT(MONTH FROM current_date))
      OR (p_publico = 'inativos' AND (c.ultima IS NULL OR c.ultima < current_date - interval '90 days'))
      OR (p_publico = 'top' AND c.ultima >= current_date - interval '90 days')
    ORDER BY c.name
    LIMIT 500
  ) lista;

  RETURN v_resultado;
END;
$$;

REVOKE ALL ON FUNCTION public.saldo_cashback(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.resgatar_cashback(uuid, numeric, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.publico_campanha(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.saldo_cashback(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resgatar_cashback(uuid, numeric, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.publico_campanha(text) TO authenticated;
