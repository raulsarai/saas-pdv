-- Etapa 4D: importação de preços e estoque por planilha (CSV).
-- Atualiza somente o que veio preenchido. SKU inexistente volta como erro.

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

revoke all on function public.importar_produtos_planilha(uuid, jsonb) from public, anon;
grant execute on function public.importar_produtos_planilha(uuid, jsonb) to authenticated;
