-- Caixa: abertura, sangria, suprimento e fechamento com conferência
-- Usa tabelas próprias (cash_sessions) para não conflitar com o caixa legado do schema inicial.

CREATE TABLE IF NOT EXISTS public.cash_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  opened_by uuid,
  opened_at timestamptz NOT NULL DEFAULT now(),
  opening_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (opening_amount >= 0),
  closed_by uuid,
  closed_at timestamptz,
  closing_amount numeric(12,2),
  expected_amount numeric(12,2),
  difference numeric(12,2),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  notes text
);

CREATE TABLE IF NOT EXISTS public.cash_session_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.cash_sessions(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('sangria', 'suprimento')),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS cash_session_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_sessions_one_open
  ON public.cash_sessions (tenant_id) WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_cash_session_movements_session
  ON public.cash_session_movements (session_id, created_at);

CREATE INDEX IF NOT EXISTS idx_sales_cash_session
  ON public.sales (cash_session_id);

ALTER TABLE public.cash_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_session_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cash_sessions_select ON public.cash_sessions;
DROP POLICY IF EXISTS cash_session_movements_select ON public.cash_session_movements;

CREATE POLICY cash_sessions_select ON public.cash_sessions
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY cash_session_movements_select ON public.cash_session_movements
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

CREATE OR REPLACE FUNCTION public.open_cash_register(
  p_tenant_id uuid,
  p_amount numeric,
  p_note text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid()
      AND role IN ('owner', 'manager', 'cashier')
  ) THEN
    RAISE EXCEPTION 'Permissão negada para abrir o caixa';
  END IF;

  IF COALESCE(p_amount, 0) < 0 THEN
    RAISE EXCEPTION 'Valor de abertura inválido';
  END IF;

  IF EXISTS (SELECT 1 FROM public.cash_sessions WHERE tenant_id = p_tenant_id AND status = 'open') THEN
    RAISE EXCEPTION 'Já existe um caixa aberto nesta loja';
  END IF;

  INSERT INTO public.cash_sessions (tenant_id, opened_by, opening_amount, notes)
  VALUES (p_tenant_id, auth.uid(), ROUND(COALESCE(p_amount, 0), 2), NULLIF(p_note, ''))
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.add_cash_movement(
  p_tenant_id uuid,
  p_register_id uuid,
  p_type text,
  p_amount numeric,
  p_note text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_status text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid()
      AND role IN ('owner', 'manager', 'cashier')
  ) THEN
    RAISE EXCEPTION 'Permissão negada para movimentar o caixa';
  END IF;

  IF p_type NOT IN ('sangria', 'suprimento') THEN
    RAISE EXCEPTION 'Tipo de movimento inválido';
  END IF;

  IF COALESCE(p_amount, 0) <= 0 THEN
    RAISE EXCEPTION 'Valor do movimento inválido';
  END IF;

  SELECT status INTO v_status
  FROM public.cash_sessions
  WHERE id = p_register_id AND tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Caixa não encontrado';
  END IF;

  IF v_status <> 'open' THEN
    RAISE EXCEPTION 'O caixa já está fechado';
  END IF;

  INSERT INTO public.cash_session_movements (tenant_id, session_id, type, amount, note, created_by)
  VALUES (p_tenant_id, p_register_id, p_type, ROUND(p_amount, 2), NULLIF(p_note, ''), auth.uid())
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.close_cash_register(
  p_tenant_id uuid,
  p_register_id uuid,
  p_closing_amount numeric,
  p_note text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_status text;
  v_opening numeric;
  v_suprimentos numeric;
  v_sangrias numeric;
  v_dinheiro numeric;
  v_esperado numeric;
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada para fechar o caixa';
  END IF;

  SELECT status, opening_amount INTO v_status, v_opening
  FROM public.cash_sessions
  WHERE id = p_register_id AND tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Caixa não encontrado';
  END IF;

  IF v_status <> 'open' THEN
    RAISE EXCEPTION 'O caixa já está fechado';
  END IF;

  SELECT
    COALESCE(SUM(CASE WHEN type = 'suprimento' THEN amount ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type = 'sangria' THEN amount ELSE 0 END), 0)
  INTO v_suprimentos, v_sangrias
  FROM public.cash_session_movements
  WHERE session_id = p_register_id;

  SELECT COALESCE(SUM(sp.amount), 0) INTO v_dinheiro
  FROM public.sale_payments sp
  JOIN public.sales s ON s.id = sp.sale_id
  WHERE s.tenant_id = p_tenant_id
    AND s.cash_session_id = p_register_id
    AND s.status = 'completed'
    AND lower(sp.method) IN ('dinheiro', 'espécie', 'especie');

  v_esperado := ROUND(v_opening + v_suprimentos - v_sangrias + v_dinheiro, 2);

  UPDATE public.cash_sessions
  SET status = 'closed',
      closed_by = auth.uid(),
      closed_at = now(),
      closing_amount = ROUND(COALESCE(p_closing_amount, 0), 2),
      expected_amount = v_esperado,
      difference = ROUND(COALESCE(p_closing_amount, 0) - v_esperado, 2),
      notes = COALESCE(NULLIF(p_note, ''), notes)
  WHERE id = p_register_id;

  RETURN jsonb_build_object(
    'expectedAmount', v_esperado,
    'closingAmount', ROUND(COALESCE(p_closing_amount, 0), 2),
    'difference', ROUND(COALESCE(p_closing_amount, 0) - v_esperado, 2)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.open_cash_register(uuid, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.add_cash_movement(uuid, uuid, text, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.close_cash_register(uuid, uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.open_cash_register(uuid, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_cash_movement(uuid, uuid, text, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_cash_register(uuid, uuid, numeric, text) TO authenticated;
