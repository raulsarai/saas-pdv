-- Vigência de promoções no fuso de São Paulo

CREATE OR REPLACE FUNCTION public.preco_promocional(
  p_variant_id uuid,
  p_preco_base numeric,
  p_data date DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date)
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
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
$function$;
