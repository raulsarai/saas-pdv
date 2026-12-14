-- Reposição v2: ignora vendas canceladas no giro

CREATE OR REPLACE FUNCTION public.purchase_suggestions(
  p_tenant_id uuid,
  p_days integer DEFAULT 90
)
RETURNS TABLE (
  variant_id uuid,
  product_id uuid,
  produto text,
  sku text,
  atributos jsonb,
  estoque integer,
  minimo integer,
  vendidos bigint,
  media_diaria numeric,
  dias_restantes numeric,
  sugestao integer,
  fornecedor text,
  prazo integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH vendas AS (
    SELECT si.variant_id, SUM(si.quantity)::bigint AS qtd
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
    b.variant_id,
    b.product_id,
    b.produto,
    b.sku,
    b.atributos,
    b.estoque,
    b.minimo,
    b.vendidos,
    b.media_diaria,
    CASE WHEN b.media_diaria > 0 THEN ROUND(b.estoque / b.media_diaria, 1) END AS dias_restantes,
    GREATEST(
      0,
      CEIL(b.media_diaria * (b.prazo + 7) + b.minimo - b.estoque)
    )::integer AS sugestao,
    b.fornecedor,
    b.prazo
  FROM base b
  WHERE b.estoque <= b.minimo
     OR (b.media_diaria > 0 AND b.estoque / b.media_diaria <= b.prazo + 3)
  ORDER BY sugestao DESC, dias_restantes NULLS LAST;
$$;

REVOKE ALL ON FUNCTION public.purchase_suggestions(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_suggestions(uuid, integer) TO authenticated;
