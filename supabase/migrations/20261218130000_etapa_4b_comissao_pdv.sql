-- Etapa 4B: simulação da comissão do vendedor no PDV.
-- Não altera a venda: só lê regras e calcula a prévia.

create or replace function public.simular_comissao(
  p_tenant_id uuid,
  p_items jsonb,
  p_desconto numeric default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
DECLARE
  v_uid uuid := auth.uid();
  v_membro boolean;
  v_cfg record;
  v_item jsonb;
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2);
  v_factor numeric := 1;
  v_linhas jsonb := '[]'::jsonb;
  v_comissao numeric(12,2) := 0;
  v_pct numeric;
  v_base numeric;
  v_valor numeric(12,2);
  v_preco numeric(12,2);
  v_qtd integer;
  v_nome text;
  v_produto uuid;
  v_categoria uuid;
  v_custo numeric(12,2);
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = v_uid
  ) INTO v_membro;

  IF NOT v_membro THEN
    RAISE EXCEPTION 'Acesso negado ao tenant informado';
  END IF;

  IF NOT public.libera_recurso_db(p_tenant_id, 'comissoes.modulo') THEN
    RETURN jsonb_build_object('liberado', false, 'total', 0, 'linhas', '[]'::jsonb);
  END IF;

  SELECT enabled, base, exclude_owner INTO v_cfg
  FROM public.commission_settings
  WHERE tenant_id = p_tenant_id;

  IF NOT FOUND OR NOT v_cfg.enabled THEN
    RETURN jsonb_build_object('liberado', true, 'ativo', false, 'total', 0, 'linhas', '[]'::jsonb);
  END IF;

  IF v_cfg.exclude_owner AND EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = v_uid AND role = 'owner'
  ) THEN
    RETURN jsonb_build_object('liberado', true, 'ativo', true, 'isento', true, 'total', 0, 'linhas', '[]'::jsonb);
  END IF;

  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 THEN
    RETURN jsonb_build_object('liberado', true, 'ativo', true, 'total', 0, 'linhas', '[]'::jsonb);
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qtd := COALESCE((v_item->>'quantity')::integer, 0);

    IF v_qtd <= 0 THEN
      CONTINUE;
    END IF;

    SELECT
      p.name,
      p.id,
      p.category_id,
      pv.unit_cost,
      CASE
        WHEN (v_item->>'unit_price') IS NOT NULL THEN (v_item->>'unit_price')::numeric
        WHEN (v_item->>'modality') = 'atacado' THEN p.wholesale_price
        ELSE p.retail_price
      END
    INTO v_nome, v_produto, v_categoria, v_custo, v_preco
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = (v_item->>'variant_id')::uuid
      AND pv.tenant_id = p_tenant_id;

    IF NOT FOUND THEN
      CONTINUE;
    END IF;

    v_subtotal := v_subtotal + ROUND(v_qtd * v_preco, 2);
  END LOOP;

  v_total := GREATEST(v_subtotal - ROUND(GREATEST(COALESCE(p_desconto, 0), 0), 2), 0);
  v_factor := CASE WHEN v_subtotal > 0 THEN v_total / v_subtotal ELSE 1 END;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qtd := COALESCE((v_item->>'quantity')::integer, 0);

    IF v_qtd <= 0 THEN
      CONTINUE;
    END IF;

    SELECT
      p.name,
      p.id,
      p.category_id,
      pv.unit_cost,
      CASE
        WHEN (v_item->>'unit_price') IS NOT NULL THEN (v_item->>'unit_price')::numeric
        WHEN (v_item->>'modality') = 'atacado' THEN p.wholesale_price
        ELSE p.retail_price
      END
    INTO v_nome, v_produto, v_categoria, v_custo, v_preco
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = (v_item->>'variant_id')::uuid
      AND pv.tenant_id = p_tenant_id;

    IF NOT FOUND THEN
      CONTINUE;
    END IF;

    SELECT cr.percent INTO v_pct
    FROM public.commission_rules cr
    WHERE cr.tenant_id = p_tenant_id
      AND cr.active
      AND (
        (cr.scope = 'product' AND cr.scope_id = v_produto)
        OR (cr.scope = 'category' AND cr.scope_id = v_categoria)
        OR (cr.scope = 'seller' AND cr.scope_id = v_uid)
        OR cr.scope = 'default'
      )
    ORDER BY CASE cr.scope
      WHEN 'product' THEN 1
      WHEN 'category' THEN 2
      WHEN 'seller' THEN 3
      ELSE 4
    END
    LIMIT 1;

    IF v_pct IS NULL THEN
      CONTINUE;
    END IF;

    v_base := CASE
      WHEN v_cfg.base = 'profit' THEN GREATEST(
        ROUND(v_qtd * v_preco * v_factor, 2) - ROUND(v_qtd * v_custo, 2), 0)
      ELSE ROUND(v_qtd * v_preco * v_factor, 2)
    END;

    v_valor := ROUND(v_base * v_pct / 100, 2);
    v_comissao := v_comissao + v_valor;

    v_linhas := v_linhas || jsonb_build_object(
      'produto', v_nome,
      'percentual', v_pct,
      'base', v_base,
      'valor', v_valor
    );
  END LOOP;

  RETURN jsonb_build_object(
    'liberado', true,
    'ativo', true,
    'base', v_cfg.base,
    'total', v_comissao,
    'linhas', v_linhas
  );
END;
$function$;

revoke all on function public.simular_comissao(uuid, jsonb, numeric) from public, anon;
grant execute on function public.simular_comissao(uuid, jsonb, numeric) to authenticated;
