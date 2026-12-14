-- Gerente pode configurar as faixas de desconto de funcionário, quando o proprietário libera

CREATE OR REPLACE FUNCTION public.save_employee_discount_tiers(
  p_tenant_id uuid,
  p_tiers jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role public.member_role;
  v_liberado boolean;
  v_chave text;
  v_valor numeric;
BEGIN
  SELECT role INTO v_role
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = auth.uid();

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Permissão negada';
  END IF;

  IF v_role = 'manager' THEN
    SELECT COALESCE((app_config->'comercial'->>'gerenteConfiguraDescontoFuncionario')::boolean, false)
    INTO v_liberado
    FROM public.store_settings
    WHERE tenant_id = p_tenant_id;

    IF NOT COALESCE(v_liberado, false) THEN
      RAISE EXCEPTION 'Permissão negada';
    END IF;
  ELSIF v_role <> 'owner' THEN
    RAISE EXCEPTION 'Permissão negada';
  END IF;

  IF p_tiers IS NULL OR jsonb_typeof(p_tiers) <> 'object' THEN
    RAISE EXCEPTION 'Faixas de desconto inválidas';
  END IF;

  FOREACH v_chave IN ARRAY ARRAY['funcionario', 'gerente', 'owner']
  LOOP
    IF NOT (p_tiers ? v_chave) THEN
      RAISE EXCEPTION 'Faixa ausente: %', v_chave;
    END IF;

    v_valor := (p_tiers->>v_chave)::numeric;

    IF v_valor < 0 OR v_valor > 100 THEN
      RAISE EXCEPTION 'A faixa % precisa ficar entre 0 e 100', v_chave;
    END IF;
  END LOOP;

  UPDATE public.store_settings
  SET app_config = jsonb_set(
    COALESCE(app_config, '{}'::jsonb),
    '{comercial}',
    COALESCE(app_config->'comercial', '{}'::jsonb)
      || jsonb_build_object('descontoFuncionario', jsonb_build_object(
        'funcionario', (p_tiers->>'funcionario')::numeric,
        'gerente', (p_tiers->>'gerente')::numeric,
        'owner', (p_tiers->>'owner')::numeric
      )),
    true
  )
  WHERE tenant_id = p_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Configurações da loja não encontradas';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.save_employee_discount_tiers(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_employee_discount_tiers(uuid, jsonb) TO authenticated;
