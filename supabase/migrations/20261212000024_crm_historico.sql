-- CRM: histórico de compras por cliente e aniversariantes

CREATE INDEX IF NOT EXISTS idx_sales_tenant_customer_name
  ON public.sales (tenant_id, lower(trim(customer_name)));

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
  SELECT id, tenant_id, name
  INTO v_cliente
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
      'itens', (
        SELECT COALESCE(jsonb_agg(si.product_name), '[]'::jsonb)
        FROM public.sale_items si
        WHERE si.sale_id = s.id
      )
    ) AS item
    FROM public.sales s
    WHERE s.tenant_id = v_cliente.tenant_id
      AND lower(trim(s.customer_name)) = lower(trim(v_cliente.name))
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
    AND lower(trim(customer_name)) = lower(trim(v_cliente.name))
    AND status = 'completed';

  RETURN jsonb_build_object(
    'cliente', v_cliente.name,
    'resumo', v_resumo,
    'vendas', v_vendas
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.aniversariantes(p_dias integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hoje date := current_date;
  v_limite date := current_date + GREATEST(COALESCE(p_dias, 30), 1);
  v_resultado jsonb;
BEGIN
  SELECT COALESCE(jsonb_agg(item ORDER BY item->>'proximo' ASC), '[]'::jsonb)
  INTO v_resultado
  FROM (
    SELECT jsonb_build_object(
      'id', c.id,
      'nome', c.name,
      'telefone', c.phone,
      'nascimento', c.birth_date,
      'proximo', proximo,
      'idade', EXTRACT(YEAR FROM age(proximo, c.birth_date))::integer
    ) AS item
    FROM (
      SELECT c.*,
        CASE
          WHEN make_date(
            EXTRACT(YEAR FROM v_hoje)::integer,
            EXTRACT(MONTH FROM c.birth_date)::integer,
            LEAST(
              EXTRACT(DAY FROM c.birth_date)::integer,
              EXTRACT(DAY FROM (date_trunc('month', make_date(
                EXTRACT(YEAR FROM v_hoje)::integer,
                EXTRACT(MONTH FROM c.birth_date)::integer,
                1
              )) + interval '1 month - 1 day'))::integer
            )
          ) >= v_hoje
          THEN make_date(
            EXTRACT(YEAR FROM v_hoje)::integer,
            EXTRACT(MONTH FROM c.birth_date)::integer,
            LEAST(
              EXTRACT(DAY FROM c.birth_date)::integer,
              EXTRACT(DAY FROM (date_trunc('month', make_date(
                EXTRACT(YEAR FROM v_hoje)::integer,
                EXTRACT(MONTH FROM c.birth_date)::integer,
                1
              )) + interval '1 month - 1 day'))::integer
            )
          )
          ELSE make_date(
            EXTRACT(YEAR FROM v_hoje)::integer + 1,
            EXTRACT(MONTH FROM c.birth_date)::integer,
            LEAST(
              EXTRACT(DAY FROM c.birth_date)::integer,
              EXTRACT(DAY FROM (date_trunc('month', make_date(
                EXTRACT(YEAR FROM v_hoje)::integer + 1,
                EXTRACT(MONTH FROM c.birth_date)::integer,
                1
              )) + interval '1 month - 1 day'))::integer
            )
          )
        END AS proximo
      FROM public.customers c
      WHERE c.birth_date IS NOT NULL
        AND c.active
        AND c.tenant_id IN (SELECT public.user_tenant_ids())
    ) c
    WHERE proximo <= v_limite
  ) lista;

  RETURN v_resultado;
END;
$$;

REVOKE ALL ON FUNCTION public.historico_cliente(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.historico_cliente(uuid, integer) TO authenticated;
REVOKE ALL ON FUNCTION public.aniversariantes(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aniversariantes(integer) TO authenticated;
