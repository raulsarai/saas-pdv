-- Promoções: percentual e preço fixo, alvo por produto e prioridade por especificidade

CREATE TABLE IF NOT EXISTS public.promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('percentual', 'preco_fixo')),
  valor numeric(12,2) NOT NULL CHECK (valor > 0),
  inicio date NOT NULL DEFAULT current_date,
  fim date,
  ativa boolean NOT NULL DEFAULT true,
  max_por_venda integer NOT NULL DEFAULT 0 CHECK (max_por_venda >= 0),
  teto_campanha integer NOT NULL DEFAULT 0 CHECK (teto_campanha >= 0),
  preco_minimo numeric(12,2) NOT NULL DEFAULT 0,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_promotions_vigencia
  ON public.promotions (tenant_id, ativa, inicio, fim);

ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS promotions_admin ON public.promotions;
CREATE POLICY promotions_admin ON public.promotions
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

CREATE TABLE IF NOT EXISTS public.promotion_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  promotion_id uuid NOT NULL REFERENCES public.promotions(id) ON DELETE CASCADE,
  escopo text NOT NULL CHECK (escopo IN ('variacao', 'produto', 'subcategoria', 'categoria')),
  target_id uuid NOT NULL,
  CONSTRAINT uq_promotion_target UNIQUE (promotion_id, escopo, target_id)
);

CREATE INDEX IF NOT EXISTS idx_promotion_targets_alvo
  ON public.promotion_targets (escopo, target_id);

ALTER TABLE public.promotion_targets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS promotion_targets_admin ON public.promotion_targets;
CREATE POLICY promotion_targets_admin ON public.promotion_targets
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.promotions p
      WHERE p.id = promotion_id AND public.is_tenant_admin(p.tenant_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.promotions p
      WHERE p.id = promotion_id AND public.is_tenant_admin(p.tenant_id)
    )
  );

ALTER TABLE public.sale_items
  ADD COLUMN IF NOT EXISTS promotion_id uuid REFERENCES public.promotions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS preco_original numeric(12,2),
  ADD COLUMN IF NOT EXISTS desconto_promocional numeric(12,2) NOT NULL DEFAULT 0;

-- Resolve o melhor preço promocional de uma variação.
-- Especificidade: variação (4) > produto (3) > subcategoria (2) > categoria (1).
CREATE OR REPLACE FUNCTION public.promocao_da_variacao(
  p_variant_id uuid,
  p_data date DEFAULT current_date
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
  p_data date DEFAULT current_date
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_promo record;
  v_preco numeric;
BEGIN
  SELECT * INTO v_promo FROM public.promocao_da_variacao(p_variant_id, p_data);

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'promotion_id', NULL, 'preco_original', p_preco_base,
      'preco', p_preco_base, 'desconto', 0, 'nome', NULL
    );
  END IF;

  v_preco := CASE
    WHEN v_promo.tipo = 'percentual' THEN p_preco_base * (1 - v_promo.valor / 100)
    ELSE v_promo.valor
  END;

  v_preco := ROUND(v_preco, 2);

  IF v_preco >= p_preco_base OR NOT EXISTS (
    SELECT 1 FROM public.promotions p
    WHERE p.id = v_promo.promotion_id AND v_preco >= p.preco_minimo
  ) THEN
    RETURN jsonb_build_object(
      'promotion_id', NULL, 'preco_original', p_preco_base,
      'preco', p_preco_base, 'desconto', 0, 'nome', NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'promotion_id', v_promo.promotion_id,
    'nome', v_promo.nome,
    'preco_original', p_preco_base,
    'preco', v_preco,
    'desconto', ROUND(p_preco_base - v_preco, 2)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.promocao_da_variacao(uuid, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.preco_promocional(uuid, numeric, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promocao_da_variacao(uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.preco_promocional(uuid, numeric, date) TO authenticated;
