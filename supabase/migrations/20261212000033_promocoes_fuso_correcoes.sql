-- Correção: mantém teto, limites e desempate por menor preço com vigência no fuso de São Paulo

CREATE OR REPLACE FUNCTION public.promocao_da_variacao(
  p_variant_id uuid,
  p_data date DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date)
)
RETURNS TABLE (
  promotion_id uuid,
  nome text,
  tipo text,
  valor numeric,
  escopo text,
  especificidade integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH alvo AS (
    SELECT
      pv.id AS variant_id,
      pv.product_id,
      pr.subcategory_id,
      pr.category_id
    FROM public.product_variants pv
    JOIN public.products pr ON pr.id = pv.product_id
    WHERE pv.id = p_variant_id
  )
  SELECT
    p.id,
    p.nome,
    p.tipo,
    p.valor,
    t.escopo,
    CASE t.escopo
      WHEN 'variacao' THEN 4
      WHEN 'produto' THEN 3
      WHEN 'subcategoria' THEN 2
      ELSE 1
    END AS especificidade
  FROM public.promotions p
  JOIN public.promotion_targets t ON t.promotion_id = p.id
  JOIN alvo a ON
    (t.escopo = 'variacao' AND t.target_id = a.variant_id)
    OR (t.escopo = 'produto' AND t.target_id = a.product_id)
    OR (t.escopo = 'subcategoria' AND t.target_id = a.subcategory_id)
    OR (t.escopo = 'categoria' AND t.target_id = a.category_id)
  WHERE p.ativa
    AND p.inicio <= p_data
    AND (p.fim IS NULL OR p.fim >= p_data)
  ORDER BY especificidade DESC, p.criado_em DESC
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.preco_promocional(
  p_variant_id uuid,
  p_preco_base numeric,
  p_data date DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date)
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH alvo AS (
    SELECT pv.id AS variant_id, pv.product_id, pr.subcategory_id, pr.category_id
    FROM public.product_variants pv
    JOIN public.products pr ON pr.id = pv.product_id
    WHERE pv.id = p_variant_id
  ),
  candidatos AS (
    SELECT
      p.id,
      p.nome,
      p.max_por_venda,
      p.teto_campanha,
      CASE t.escopo WHEN 'variacao' THEN 4 WHEN 'produto' THEN 3 WHEN 'subcategoria' THEN 2 ELSE 1 END AS especificidade,
      ROUND(
        CASE WHEN p.tipo = 'percentual' THEN p_preco_base * (1 - p.valor / 100) ELSE p.valor END,
        2
      ) AS preco
    FROM public.promotions p
    JOIN public.promotion_targets t ON t.promotion_id = p.id
    JOIN alvo a ON
      (t.escopo = 'variacao' AND t.target_id = a.variant_id)
      OR (t.escopo = 'produto' AND t.target_id = a.product_id)
      OR (t.escopo = 'subcategoria' AND t.target_id = a.subcategory_id)
      OR (t.escopo = 'categoria' AND t.target_id = a.category_id)
    WHERE p.ativa
      AND p.inicio <= p_data
      AND (p.fim IS NULL OR p.fim >= p_data)
      AND (
        p.teto_campanha = 0
        OR (
          SELECT COALESCE(SUM(si.quantity), 0)
          FROM public.sale_items si
          JOIN public.sales s ON s.id = si.sale_id
          WHERE si.promotion_id = p.id AND s.status = 'completed'
        ) < p.teto_campanha
      )
  ),
  escolhida AS (
    SELECT *
    FROM candidatos
    WHERE preco < p_preco_base AND preco >= (
      SELECT p.preco_minimo FROM public.promotions p WHERE p.id = candidatos.id
    )
    ORDER BY especificidade DESC, preco ASC, id DESC
    LIMIT 1
  )
  SELECT COALESCE(
    (
      SELECT jsonb_build_object(
        'promotion_id', e.id,
        'nome', e.nome,
        'preco_original', p_preco_base,
        'preco', e.preco,
        'desconto', ROUND(p_preco_base - e.preco, 2),
        'max_por_venda', e.max_por_venda,
        'teto_campanha', e.teto_campanha
      )
      FROM escolhida e
    ),
    jsonb_build_object(
      'promotion_id', NULL,
      'nome', NULL,
      'preco_original', p_preco_base,
      'preco', p_preco_base,
      'desconto', 0,
      'max_por_venda', 0,
      'teto_campanha', 0
    )
  );
$$;

REVOKE ALL ON FUNCTION public.promocao_da_variacao(uuid, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.preco_promocional(uuid, numeric, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promocao_da_variacao(uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.preco_promocional(uuid, numeric, date) TO authenticated;
