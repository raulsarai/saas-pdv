-- Fechamento de caixa com conferência por forma de pagamento
-- Guarda, para cada fechamento, o esperado x contado de cada forma de pagamento
-- e exige justificativa quando houver diferença.

ALTER TABLE public.cash_sessions
  ADD COLUMN IF NOT EXISTS total_difference numeric(12,2);

CREATE TABLE IF NOT EXISTS public.cash_session_counts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.cash_sessions(id) ON DELETE CASCADE,
  method text NOT NULL,
  is_cash boolean NOT NULL DEFAULT false,
  expected_amount numeric(12,2) NOT NULL DEFAULT 0,
  counted_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (counted_amount >= 0),
  difference numeric(12,2) NOT NULL DEFAULT 0,
  sales_count integer NOT NULL DEFAULT 0 CHECK (sales_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, method)
);

CREATE INDEX IF NOT EXISTS idx_cash_session_counts_tenant
  ON public.cash_session_counts (tenant_id, session_id);

ALTER TABLE public.cash_session_counts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cash_session_counts_select ON public.cash_session_counts;

CREATE POLICY cash_session_counts_select ON public.cash_session_counts
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

REVOKE ALL ON public.cash_session_counts FROM anon;
GRANT SELECT ON public.cash_session_counts TO authenticated;

CREATE OR REPLACE FUNCTION public.close_cash_register_v2(
  p_tenant_id uuid,
  p_register_id uuid,
  p_counts jsonb,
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
  v_row record;
  v_expected numeric;
  v_counted numeric;
  v_diff numeric;
  v_is_cash boolean;
  v_is_info boolean;
  v_cash_expected numeric := 0;
  v_cash_counted numeric := 0;
  v_cash_diff numeric := 0;
  v_total_diff numeric := 0;
  v_has_diff boolean := false;
  v_result jsonb := '[]'::jsonb;
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada para fechar o caixa';
  END IF;

  IF jsonb_typeof(p_counts) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Informe o valor contado de cada forma de pagamento';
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

  FOR v_row IN
    WITH vendas AS (
      SELECT
        CASE
          WHEN lower(btrim(sp.method)) IN ('dinheiro', 'espécie', 'especie') THEN 'dinheiro'
          ELSE lower(btrim(sp.method))
        END AS chave,
        min(btrim(sp.method)) AS rotulo,
        COALESCE(SUM(sp.amount), 0) AS total,
        COUNT(DISTINCT s.id) AS qtd
      FROM public.sale_payments sp
      JOIN public.sales s ON s.id = sp.sale_id
      WHERE s.tenant_id = p_tenant_id
        AND s.cash_session_id = p_register_id
        AND s.status = 'completed'
      GROUP BY 1
    ),
    base AS (
      SELECT chave, CASE WHEN chave = 'dinheiro' THEN 'Dinheiro' ELSE rotulo END AS rotulo, total, qtd
      FROM vendas
      UNION ALL
      SELECT 'dinheiro', 'Dinheiro', 0, 0
      WHERE NOT EXISTS (SELECT 1 FROM vendas WHERE chave = 'dinheiro')
    )
    SELECT chave, rotulo, total, qtd FROM base ORDER BY (chave <> 'dinheiro'), rotulo
  LOOP
    v_is_cash := v_row.chave = 'dinheiro';
    v_is_info := v_row.chave = 'cashback';

    v_expected := ROUND(
      v_row.total + CASE WHEN v_is_cash THEN v_opening + v_suprimentos - v_sangrias ELSE 0 END,
      2
    );

    IF v_is_info THEN
      v_counted := v_expected;
    ELSE
      SELECT (c->>'amount')::numeric INTO v_counted
      FROM jsonb_array_elements(p_counts) c
      WHERE CASE
              WHEN lower(btrim(c->>'method')) IN ('dinheiro', 'espécie', 'especie') THEN 'dinheiro'
              ELSE lower(btrim(c->>'method'))
            END = v_row.chave
      LIMIT 1;

      IF v_counted IS NULL THEN
        RAISE EXCEPTION 'Informe o valor contado de %', v_row.rotulo;
      END IF;

      IF v_counted < 0 THEN
        RAISE EXCEPTION 'Valor contado inválido para %', v_row.rotulo;
      END IF;
    END IF;

    v_counted := ROUND(v_counted, 2);
    v_diff := ROUND(v_counted - v_expected, 2);

    INSERT INTO public.cash_session_counts (
      tenant_id, session_id, method, is_cash, expected_amount, counted_amount, difference, sales_count
    ) VALUES (
      p_tenant_id, p_register_id, v_row.rotulo, v_is_cash, v_expected, v_counted, v_diff, v_row.qtd
    );

    v_total_diff := v_total_diff + v_diff;

    IF ABS(v_diff) > 0.009 THEN
      v_has_diff := true;
    END IF;

    IF v_is_cash THEN
      v_cash_expected := v_expected;
      v_cash_counted := v_counted;
      v_cash_diff := v_diff;
    END IF;

    v_result := v_result || jsonb_build_object(
      'method', v_row.rotulo,
      'expected', v_expected,
      'counted', v_counted,
      'difference', v_diff,
      'isCash', v_is_cash,
      'salesCount', v_row.qtd
    );
  END LOOP;

  IF v_has_diff AND length(btrim(COALESCE(p_note, ''))) < 3 THEN
    RAISE EXCEPTION 'Informe a justificativa da diferença';
  END IF;

  UPDATE public.cash_sessions
  SET status = 'closed',
      closed_by = auth.uid(),
      closed_at = now(),
      closing_amount = v_cash_counted,
      expected_amount = v_cash_expected,
      difference = v_cash_diff,
      total_difference = ROUND(v_total_diff, 2),
      notes = COALESCE(NULLIF(btrim(p_note), ''), notes)
  WHERE id = p_register_id;

  RETURN jsonb_build_object(
    'expectedAmount', v_cash_expected,
    'closingAmount', v_cash_counted,
    'difference', v_cash_diff,
    'totalDifference', ROUND(v_total_diff, 2),
    'methods', v_result
  );
END;
$$;

REVOKE ALL ON FUNCTION public.close_cash_register_v2(uuid, uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_cash_register_v2(uuid, uuid, jsonb, text) TO authenticated;
