-- Papéis v2: correções de segurança e gestão por gerente autorizado
-- 1) minhas_permissoes não soma papéis alheios e aceita a loja explicitamente
-- 2) seed_default_roles deixa de ser exposto a usuários logados
-- 3) set_member_role valida a loja do papel
-- 4) Gerente com o módulo Papéis (editar) pode gerir papéis, sem escalar poder

DROP FUNCTION IF EXISTS public.minhas_permissoes();

CREATE OR REPLACE FUNCTION public.minhas_permissoes(p_tenant_id uuid DEFAULT NULL)
RETURNS TABLE (modulo text, ver boolean, editar boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH eu AS (
    SELECT tm.tenant_id, tm.role, tm.custom_role_id
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND (p_tenant_id IS NULL OR tm.tenant_id = p_tenant_id)
    ORDER BY tm.tenant_id
    LIMIT 1
  ),
  papel AS (
    SELECT COALESCE(
      (SELECT r.id
         FROM public.custom_roles r
         JOIN eu ON r.id = eu.custom_role_id AND r.tenant_id = eu.tenant_id),
      (SELECT r.id
         FROM public.custom_roles r
         JOIN eu ON r.tenant_id = eu.tenant_id
        WHERE r.is_system AND r.base_role = eu.role
        ORDER BY r.nome
        LIMIT 1)
    ) AS id
  )
  SELECT m AS modulo, true AS ver, true AS editar
  FROM eu, unnest(ARRAY[
    'dashboard','pdv','caixa','clientes','inativos','fidelidade','comissoes','pedidos',
    'agenda','servicos','profissionais','produtos','categorias','insumos','fornecedores',
    'compras','perdas','promocoes','relatorios','reposicao','configuracoes','equipe',
    'auditoria','seguranca','whatsapp','pagamentos','papeis'
  ]) AS m
  WHERE eu.role = 'owner'
  UNION ALL
  SELECT p.modulo, p.ver, p.editar
  FROM eu, papel, public.role_permissions p
  WHERE eu.role <> 'owner' AND p.role_id = papel.id;
$$;

REVOKE ALL ON FUNCTION public.minhas_permissoes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.minhas_permissoes(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.pode(p_modulo text, p_acao text DEFAULT 'ver')
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.minhas_permissoes() mp
    WHERE mp.modulo = p_modulo
      AND CASE WHEN p_acao = 'editar' THEN mp.editar ELSE mp.ver END
  );
$$;

REVOKE ALL ON FUNCTION public.pode(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pode(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_manage_roles(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_tenant_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.minhas_permissoes(p_tenant_id) mp
    WHERE mp.modulo = 'papeis' AND mp.editar
  );
$$;

REVOKE ALL ON FUNCTION public.can_manage_roles(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_roles(uuid) TO authenticated;

-- Somente processos de servidor semeiam papéis
REVOKE ALL ON FUNCTION public.seed_default_roles(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_default_roles(uuid) TO service_role;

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
  v_sou_dono boolean;
  v_ver boolean;
  v_editar boolean;
BEGIN
  IF NOT public.can_manage_roles(p_tenant_id) THEN
    RAISE EXCEPTION 'Sem permissão para alterar papéis.';
  END IF;

  v_sou_dono := EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  );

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

  IF v_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.custom_roles WHERE id = v_id AND tenant_id = p_tenant_id
  ) THEN
    RAISE EXCEPTION 'Papel não encontrado nesta loja.';
  END IF;

  IF NOT v_sou_dono THEN
    IF p_base_role = 'owner' THEN
      RAISE EXCEPTION 'Somente o dono cria papéis com base Proprietário.';
    END IF;

    IF v_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.custom_roles WHERE id = v_id AND base_role = 'owner'
    ) THEN
      RAISE EXCEPTION 'Somente o dono altera papéis com base Proprietário.';
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_permissoes, '[]'::jsonb))
    LOOP
      v_ver := COALESCE((v_item->>'ver')::boolean, false);
      v_editar := COALESCE((v_item->>'editar')::boolean, false);

      IF (v_ver OR v_editar) AND NOT EXISTS (
        SELECT 1 FROM public.minhas_permissoes(p_tenant_id) mp
        WHERE mp.modulo = v_item->>'modulo'
          AND (NOT v_ver OR mp.ver)
          AND (NOT v_editar OR mp.editar)
      ) THEN
        RAISE EXCEPTION 'Você não pode conceder acesso a "%" porque não o possui.', v_item->>'modulo';
      END IF;
    END LOOP;
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO public.custom_roles (tenant_id, nome, descricao, base_role)
    VALUES (p_tenant_id, v_nome, COALESCE(p_descricao, ''), p_base_role)
    RETURNING id INTO v_id;
  ELSE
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
    v_ver := COALESCE((v_item->>'ver')::boolean, false);
    v_editar := COALESCE((v_item->>'editar')::boolean, false);

    IF v_ver OR v_editar THEN
      INSERT INTO public.role_permissions (role_id, tenant_id, modulo, ver, editar)
      VALUES (v_id, p_tenant_id, v_item->>'modulo', v_ver OR v_editar, v_editar)
      ON CONFLICT (role_id, modulo) DO UPDATE
      SET ver = EXCLUDED.ver, editar = EXCLUDED.editar, tenant_id = EXCLUDED.tenant_id;
    END IF;
  END LOOP;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_custom_role(p_tenant_id uuid, p_role_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_sistema boolean;
  v_base public.member_role;
  v_sou_dono boolean;
BEGIN
  IF NOT public.can_manage_roles(p_tenant_id) THEN
    RAISE EXCEPTION 'Sem permissão para excluir papéis.';
  END IF;

  SELECT is_system, base_role INTO v_sistema, v_base
  FROM public.custom_roles
  WHERE id = p_role_id AND tenant_id = p_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Papel não encontrado nesta loja.';
  END IF;

  v_sou_dono := EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  );

  IF v_sistema THEN
    RAISE EXCEPTION 'Papel padrão não pode ser excluído.';
  END IF;

  IF v_base = 'owner' AND NOT v_sou_dono THEN
    RAISE EXCEPTION 'Somente o dono exclui papéis com base Proprietário.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.tenant_members WHERE custom_role_id = p_role_id) THEN
    RAISE EXCEPTION 'Há membros usando este papel. Troque o papel deles antes.';
  END IF;

  DELETE FROM public.custom_roles WHERE id = p_role_id AND tenant_id = p_tenant_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_member_role(p_member_id uuid, p_role_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid;
  v_alvo public.member_role;
  v_base public.member_role;
  v_sou_dono boolean;
BEGIN
  SELECT tenant_id, role INTO v_tenant, v_alvo
  FROM public.tenant_members WHERE id = p_member_id;

  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Membro não encontrado.';
  END IF;

  IF NOT public.can_manage_roles(v_tenant) THEN
    RAISE EXCEPTION 'Sem permissão para trocar papéis.';
  END IF;

  v_sou_dono := EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = v_tenant AND user_id = auth.uid() AND role = 'owner'
  );

  IF NOT v_sou_dono AND v_alvo = 'owner' THEN
    RAISE EXCEPTION 'Somente o dono altera o acesso de outro proprietário.';
  END IF;

  IF p_role_id IS NOT NULL THEN
    SELECT base_role INTO v_base
    FROM public.custom_roles
    WHERE id = p_role_id AND tenant_id = v_tenant;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Este papel não pertence a esta loja.';
    END IF;

    IF v_base = 'owner' AND v_alvo <> 'owner' THEN
      RAISE EXCEPTION 'Papéis com base Proprietário só podem ser atribuídos a proprietários.';
    END IF;

    IF NOT v_sou_dono AND EXISTS (
      SELECT 1 FROM public.role_permissions rp
      WHERE rp.role_id = p_role_id
        AND NOT EXISTS (
          SELECT 1 FROM public.minhas_permissoes(v_tenant) mp
          WHERE mp.modulo = rp.modulo
            AND (NOT rp.ver OR mp.ver)
            AND (NOT rp.editar OR mp.editar)
        )
    ) THEN
      RAISE EXCEPTION 'Você não pode atribuir um papel com permissões que você não possui.';
    END IF;
  END IF;

  UPDATE public.tenant_members SET custom_role_id = p_role_id WHERE id = p_member_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.listar_membros()
RETURNS TABLE (membro_id uuid, email text, papel_base text, custom_role_id uuid, papel_nome text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT tm.id, u.email::text, tm.role::text, tm.custom_role_id, r.nome
  FROM public.tenant_members tm
  JOIN auth.users u ON u.id = tm.user_id
  LEFT JOIN public.custom_roles r ON r.id = tm.custom_role_id
  WHERE tm.tenant_id IN (
          SELECT t.tenant_id FROM public.tenant_members t WHERE t.user_id = auth.uid()
        )
    AND public.can_manage_roles(tm.tenant_id)
  ORDER BY u.email;
$$;

REVOKE ALL ON FUNCTION public.save_custom_role(uuid, uuid, text, text, public.member_role, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_custom_role(uuid, uuid, text, text, public.member_role, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_custom_role(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_custom_role(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.set_member_role(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_member_role(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.listar_membros() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_membros() TO authenticated;
