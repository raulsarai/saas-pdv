-- Nome de papel repetido: mensagem clara em vez de erro de constraint

CREATE OR REPLACE FUNCTION public.save_custom_role(
  p_tenant_id uuid,
  p_role_id uuid,
  p_nome text,
  p_descricao text,
  p_base_role public.member_role,
  p_permissoes jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid := p_role_id;
  v_item jsonb;
  v_nome text := btrim(COALESCE(p_nome, ''));
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Apenas o dono pode alterar papéis.';
  END IF;

  IF length(v_nome) < 2 THEN
    RAISE EXCEPTION 'Informe um nome com pelo menos 2 letras.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.custom_roles
    WHERE tenant_id = p_tenant_id
      AND lower(nome) = lower(v_nome)
      AND id IS DISTINCT FROM v_id
  ) THEN
    RAISE EXCEPTION 'Já existe um papel chamado "%". Escolha outro nome.', v_nome;
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO public.custom_roles (tenant_id, nome, descricao, base_role)
    VALUES (p_tenant_id, v_nome, COALESCE(p_descricao, ''), p_base_role)
    RETURNING id INTO v_id;
  ELSE
    IF NOT EXISTS (
      SELECT 1 FROM public.custom_roles WHERE id = v_id AND tenant_id = p_tenant_id
    ) THEN
      RAISE EXCEPTION 'Papel não encontrado nesta loja.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.custom_roles
      WHERE id = v_id AND is_system AND nome <> v_nome
    ) THEN
      RAISE EXCEPTION 'Papel padrão não pode ser renomeado.';
    END IF;

    UPDATE public.custom_roles
    SET nome = v_nome,
        descricao = COALESCE(p_descricao, ''),
        base_role = p_base_role,
        updated_at = now()
    WHERE id = v_id AND tenant_id = p_tenant_id;
  END IF;

  DELETE FROM public.role_permissions WHERE role_id = v_id AND tenant_id = p_tenant_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_permissoes, '[]'::jsonb))
  LOOP
    IF COALESCE((v_item->>'ver')::boolean, false) OR COALESCE((v_item->>'editar')::boolean, false) THEN
      INSERT INTO public.role_permissions (role_id, tenant_id, modulo, ver, editar)
      VALUES (
        v_id, p_tenant_id, v_item->>'modulo',
        COALESCE((v_item->>'ver')::boolean, false),
        COALESCE((v_item->>'editar')::boolean, false)
      )
      ON CONFLICT (role_id, modulo) DO UPDATE
      SET ver = EXCLUDED.ver, editar = EXCLUDED.editar, tenant_id = EXCLUDED.tenant_id;
    END IF;
  END LOOP;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_custom_role(uuid, uuid, text, text, public.member_role, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_custom_role(uuid, uuid, text, text, public.member_role, jsonb) TO authenticated;
