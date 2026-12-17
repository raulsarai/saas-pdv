-- Testes do core: finalize_sale, caixa e RLS.
-- Rode contra um banco de teste (nunca produção):
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
--     -v tenant=SEU_TENANT_DE_TESTE \
--     -v dono=UUID_DO_DONO \
--     -v outro=UUID_DE_OUTRO_TENANT_MEMBRO \
--     -f supabase/tests/core.sql
--
-- Tudo roda em uma transação e termina em ROLLBACK: nada fica gravado.

\set ON_ERROR_STOP on

BEGIN;

CREATE SCHEMA IF NOT EXISTS tests;

CREATE OR REPLACE FUNCTION tests.ok(p_condicao boolean, p_mensagem text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_condicao IS NOT TRUE THEN
    RAISE EXCEPTION 'FALHOU: %', p_mensagem;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION tests.falhou(p_sql text)
RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN false;
EXCEPTION WHEN OTHERS THEN
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION tests.login(p_uid uuid)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
END;
$$;

-- ---------------------------------------------------------------- RLS
DO $$
DECLARE
  v_vazou integer;
BEGIN
  PERFORM tests.login(:'dono');

  EXECUTE 'SET LOCAL ROLE authenticated';

  SELECT count(*) INTO v_vazou
  FROM public.products
  WHERE tenant_id <> :'tenant';

  PERFORM tests.ok(v_vazou = 0, 'RLS: products vazou linha de outro tenant');

  EXECUTE 'RESET ROLE';

  PERFORM tests.login(:'outro');
  EXECUTE 'SET LOCAL ROLE authenticated';

  SELECT count(*) INTO v_vazou
  FROM public.products
  WHERE tenant_id = :'tenant';

  PERFORM tests.ok(v_vazou = 0, 'RLS: membro de outro tenant enxergou produtos alheios');

  EXECUTE 'RESET ROLE';
END $$;

-- ------------------------------------------------------- finalize_sale
DO $$
DECLARE
  v_variant uuid;
  v_estoque integer;
  v_venda uuid;
  v_venda2 uuid;
  v_total numeric;
  v_itens jsonb;
  v_pagamento jsonb;
  v_preco numeric;
BEGIN
  PERFORM tests.login(:'dono');

  SELECT pv.id, pv.stock_quantity, pv.retail_price
    INTO v_variant, v_estoque, v_preco
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id
  WHERE pv.tenant_id = :'tenant' AND NOT p.is_kit AND pv.stock_quantity > 5
  LIMIT 1;

  IF v_variant IS NULL THEN
    RAISE NOTICE 'Sem variação com estoque > 5: testes de venda pulados';
    RETURN;
  END IF;

  v_itens := jsonb_build_array(jsonb_build_object(
    'variant_id', v_variant, 'quantity', 1, 'modality', 'varejo'
  ));

  -- carrinho vazio
  PERFORM tests.ok(
    tests.falhou(format($f$SELECT public.finalize_sale(%L, NULL, 'teste-vazio', NULL, 0, '[]'::jsonb, '[]'::jsonb)$f$, :'tenant')),
    'finalize_sale aceitou carrinho vazio'
  );

  -- estoque insuficiente
  PERFORM tests.ok(
    tests.falhou(format($f$SELECT public.finalize_sale(%L, NULL, 'teste-estoque', NULL, 0,
      %L::jsonb, '[]'::jsonb)$f$, :'tenant',
      jsonb_build_array(jsonb_build_object('variant_id', v_variant, 'quantity', 999999, 'modality', 'varejo'))::text)),
    'finalize_sale aceitou venda sem estoque'
  );

  -- pagamento que não fecha com o total
  PERFORM tests.ok(
    tests.falhou(format($f$SELECT public.finalize_sale(%L, NULL, 'teste-pagamento', NULL, 0,
      %L::jsonb, %L::jsonb)$f$, :'tenant', v_itens::text,
      jsonb_build_array(jsonb_build_object('method', 'Pix', 'amount', 0.01))::text)),
    'finalize_sale aceitou pagamento diferente do total'
  );

  -- venda válida
  SELECT public.finalize_sale(
    :'tenant', NULL, 'teste-ok', 'Cliente Teste', 0,
    v_itens,
    jsonb_build_array(jsonb_build_object('method', 'Pix', 'amount', v_preco))
  ) INTO v_venda;

  PERFORM tests.ok(v_venda IS NOT NULL, 'finalize_sale não devolveu a venda');

  SELECT total INTO v_total FROM public.sales WHERE id = v_venda;
  PERFORM tests.ok(v_total = v_preco, 'total da venda diferente do preço de varejo');

  SELECT stock_quantity INTO v_estoque FROM public.product_variants WHERE id = v_variant;
  PERFORM tests.ok(v_estoque >= 0, 'estoque ficou negativo');

  -- idempotência
  SELECT public.finalize_sale(
    :'tenant', NULL, 'teste-ok', 'Cliente Teste', 0,
    v_itens,
    jsonb_build_array(jsonb_build_object('method', 'Pix', 'amount', v_preco))
  ) INTO v_venda2;

  PERFORM tests.ok(v_venda2 = v_venda, 'idempotência falhou: gerou segunda venda');
END $$;

-- --------------------------------------------------------------- caixa
DO $$
DECLARE
  v_sessao uuid;
  v_resultado jsonb;
BEGIN
  PERFORM tests.login(:'dono');

  SELECT public.open_cash_register(:'tenant', 100, 'teste automatizado') INTO v_sessao;
  PERFORM tests.ok(v_sessao IS NOT NULL, 'não abriu o caixa');

  PERFORM tests.ok(
    tests.falhou(format($f$SELECT public.open_cash_register(%L, 50, 'duplicado')$f$, :'tenant')),
    'abriu dois caixas ao mesmo tempo'
  );

  PERFORM public.add_cash_movement(:'tenant', v_sessao, 'sangria', 30, 'teste');
  PERFORM public.add_cash_movement(:'tenant', v_sessao, 'suprimento', 10, 'teste');

  PERFORM tests.ok(
    tests.falhou(format($f$SELECT public.add_cash_movement(%L, %L, 'sangria', -5, 'negativo')$f$, :'tenant', v_sessao)),
    'aceitou sangria negativa'
  );

  SELECT public.close_cash_register(:'tenant', v_sessao, 80, 'fechamento teste') INTO v_resultado;

  PERFORM tests.ok((v_resultado->>'expectedAmount')::numeric = 80,
    'valor esperado do caixa errado (100 + 10 - 30 = 80)');
  PERFORM tests.ok((v_resultado->>'difference')::numeric = 0,
    'diferença deveria ser zero');

  PERFORM tests.ok(
    tests.falhou(format($f$SELECT public.close_cash_register(%L, %L, 80, 'de novo')$f$, :'tenant', v_sessao)),
    'fechou o mesmo caixa duas vezes'
  );
END $$;

-- -------------------------------------------------------------- billing
DO $$
DECLARE
  v_assinatura jsonb;
  v_limite integer;
BEGIN
  PERFORM tests.login(:'dono');

  SELECT public.minha_assinatura(:'tenant') INTO v_assinatura;
  PERFORM tests.ok(v_assinatura IS NOT NULL, 'minha_assinatura não devolveu nada');
  PERFORM tests.ok((v_assinatura->'plano'->>'nome') IS NOT NULL, 'assinatura sem plano');

  SELECT public.limite_operadores(:'tenant') INTO v_limite;
  PERFORM tests.ok(v_limite IS NULL OR v_limite > 0, 'limite de operadores inválido');
END $$;

ROLLBACK;

\echo 'Testes do core passaram.'
