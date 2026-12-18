-- Correções da Etapa 4: gate da importação, vendedor na prévia e base de lucro.

-- 1) Importação passa a exigir o recurso do plano.
create or replace function public.importar_produtos_planilha(
  p_tenant_id uuid,
  p_itens jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
DECLARE
  v_role public.member_role;
  v_item jsonb;
  v_sku text;
  v_preco numeric;
  v_atacado numeric;
  v_estoque integer;
  v_produto uuid;
  v_variante uuid;
  v_atualizados integer := 0;
  v_nao_encontrados jsonb := '[]'::jsonb;
  v_invalidos jsonb := '[]'::jsonb;
BEGIN
  SELECT role INTO v_role
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = auth.uid();

  IF v_role IS NULL OR v_role NOT IN ('owner', 'manager') THEN
    RAISE EXCEPTION 'Somente dono ou gerente pode importar planilha';
  END IF;

  PERFORM public.exigir_recurso_db(p_tenant_id, 'prod.importacao');

  IF jsonb_typeof(p_itens) IS DISTINCT FROM 'array' OR jsonb_array_length(p_itens) = 0 THEN
    RAISE EXCEPTION 'Nenhuma linha para importar';
  END IF;

  IF jsonb_array_length(p_itens) > 2000 THEN
    RAISE EXCEPTION 'Envie no máximo 2000 linhas por vez';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_itens)
  LOOP
    v_sku := trim(COALESCE(v_item->>'sku', ''));

    IF v_sku = '' THEN
      v_invalidos := v_invalidos || jsonb_build_object('sku', v_sku, 'motivo', 'SKU vazio');
      CONTINUE;
    END IF;

    v_preco := NULLIF(v_item->>'retail_price', '')::numeric;
    v_atacado := NULLIF(v_item->>'wholesale_price', '')::numeric;
    v_estoque := NULLIF(v_item->>'stock', '')::integer;

    IF (v_preco IS NOT NULL AND v_preco < 0)
       OR (v_atacado IS NOT NULL AND v_atacado < 0)
       OR (v_estoque IS NOT NULL AND v_estoque < 0) THEN
      v_invalidos := v_invalidos || jsonb_build_object('sku', v_sku, 'motivo', 'Valor negativo');
      CONTINUE;
    END IF;

    SELECT p.id INTO v_produto
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.tenant_id = p_tenant_id AND pv.sku = v_sku
    LIMIT 1;

    IF v_produto IS NULL THEN
      v_nao_encontrados := v_nao_encontrados || to_jsonb(v_sku);
      CONTINUE;
    END IF;

    IF v_preco IS NOT NULL OR v_atacado IS NOT NULL THEN
      UPDATE public.products
      SET
        retail_price = COALESCE(v_preco, retail_price),
        wholesale_price = COALESCE(v_atacado, wholesale_price)
      WHERE id = v_produto AND tenant_id = p_tenant_id;
    END IF;

    IF v_estoque IS NOT NULL THEN
      FOR v_variante IN
        SELECT id FROM public.product_variants
        WHERE tenant_id = p_tenant_id AND sku = v_sku
      LOOP
        UPDATE public.product_variants
        SET stock_quantity = v_estoque
        WHERE id = v_variante;
      END LOOP;
    END IF;

    v_atualizados := v_atualizados + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'atualizados', v_atualizados,
    'nao_encontrados', v_nao_encontrados,
    'invalidos', v_invalidos
  );
END;
$function$;

-- 2) Simulação com vendedor escolhido e base de lucro igual ao fechamento.
drop function if exists public.simular_comissao(uuid, jsonb, numeric);

create or replace function public.simular_comissao(
  p_tenant_id uuid,
  p_items jsonb,
  p_desconto numeric default 0,
  p_seller_user_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
DECLARE
  v_uid uuid := auth.uid();
  v_seller uuid := auth.uid();
  v_membro boolean;
  v_seller_role public.member_role;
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
  v_embutido numeric(12,2);
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = v_uid
  ) INTO v_membro;

  IF NOT v_membro THEN
    RAISE EXCEPTION 'Acesso negado ao tenant informado';
  END IF;

  IF p_seller_user_id IS NOT NULL AND p_seller_user_id <> v_uid THEN
    SELECT role INTO v_seller_role
    FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = p_seller_user_id;

    IF v_seller_role IS NULL THEN
      RAISE EXCEPTION 'Vendedor não pertence à equipe';
    END IF;

    v_seller := p_seller_user_id;
  ELSE
    SELECT role INTO v_seller_role
    FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = v_uid;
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

  IF v_cfg.exclude_owner AND v_seller_role = 'owner' THEN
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
      p.name, p.id, p.category_id, pv.unit_cost,
      (p.card_fee_pct + p.sales_tax_pct + p.fixed_cost_pct),
      CASE
        WHEN (v_item->>'unit_price') IS NOT NULL THEN (v_item->>'unit_price')::numeric
        WHEN (v_item->>'modality') = 'atacado' THEN p.wholesale_price
        ELSE p.retail_price
      END
    INTO v_nome, v_produto, v_categoria, v_custo, v_embutido, v_preco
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
      p.name, p.id, p.category_id, pv.unit_cost,
      (p.card_fee_pct + p.sales_tax_pct + p.fixed_cost_pct),
      CASE
        WHEN (v_item->>'unit_price') IS NOT NULL THEN (v_item->>'unit_price')::numeric
        WHEN (v_item->>'modality') = 'atacado' THEN p.wholesale_price
        ELSE p.retail_price
      END
    INTO v_nome, v_produto, v_categoria, v_custo, v_embutido, v_preco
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
        OR (cr.scope = 'seller' AND cr.scope_id = v_seller)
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
        ROUND(v_qtd * v_preco * v_factor, 2)
          - ROUND(v_qtd * v_custo, 2)
          - ROUND(v_qtd * v_preco * v_factor * v_embutido / 100, 2), 0)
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

revoke all on function public.simular_comissao(uuid, jsonb, numeric, uuid) from public, anon;
grant execute on function public.simular_comissao(uuid, jsonb, numeric, uuid) to authenticated;
