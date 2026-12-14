-- Papéis personalizados: o dono cria cargos e define o que cada um enxerga
-- Segurança em duas camadas: o cargo personalizado herda um papel base
-- (owner/manager/cashier) que continua valendo nas políticas RLS existentes.
-- As permissões por módulo controlam menu, telas e ações na interface.

CREATE TABLE IF NOT EXISTS public.custom_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (length(btrim(nome)) BETWEEN 2 AND 60),
  descricao text NOT NULL DEFAULT '',
  base_role public.member_role NOT NULL DEFAULT 'cashier',
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, nome)
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
  role_id uuid NOT NULL REFERENCES public.custom_roles(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  modulo text NOT NULL,
  ver boolean NOT NULL DEFAULT false,
  editar boolean NOT NULL DEFAULT false,
  PRIMARY KEY (role_id, modulo)
);

ALTER TABLE public.tenant_members
  ADD COLUMN IF NOT EXISTS custom_role_id uuid REFERENCES public.custom_roles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_custom_roles_tenant ON public.custom_roles (tenant_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_tenant ON public.role_permissions (tenant_id);

ALTER TABLE public.custom_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS custom_roles_select ON public.custom_roles;
CREATE POLICY custom_roles_select ON public.custom_roles
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

DROP POLICY IF EXISTS role_permissions_select ON public.role_permissions;
CREATE POLICY role_permissions_select ON public.role_permissions
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

REVOKE ALL ON public.custom_roles FROM anon, authenticated;
REVOKE ALL ON public.role_permissions FROM anon, authenticated;
GRANT SELECT ON public.custom_roles TO authenticated;
GRANT SELECT ON public.role_permissions TO authenticated;

-- Cargos padrão de uma loja nova. Idempotente.
CREATE OR REPLACE FUNCTION public.seed_default_roles(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_dono uuid;
  v_gerente uuid;
  v_caixa uuid;
BEGIN
  INSERT INTO public.custom_roles (tenant_id, nome, descricao, base_role, is_system)
  VALUES (p_tenant_id, 'Dono', 'Acesso total, inclusive financeiro e segurança', 'owner', true)
  ON CONFLICT (tenant_id, nome) DO NOTHING
  RETURNING id INTO v_dono;

  INSERT INTO public.custom_roles (tenant_id, nome, descricao, base_role, is_system)
  VALUES (p_tenant_id, 'Gerente', 'Operação completa, sem segurança e auditoria', 'manager', true)
  ON CONFLICT (tenant_id, nome) DO NOTHING
  RETURNING id INTO v_gerente;

  INSERT INTO public.custom_roles (tenant_id, nome, descricao, base_role, is_system)
  VALUES (p_tenant_id, 'Atendente', 'PDV, caixa e clientes', 'cashier', true)
  ON CONFLICT (tenant_id, nome) DO NOTHING
  RETURNING id INTO v_caixa;

  IF v_gerente IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, tenant_id, modulo, ver, editar)
    SELECT v_gerente, p_tenant_id, m, true, true
    FROM unnest(ARRAY[
      'dashboard','pdv','caixa','clientes','inativos','fidelidade','comissoes',
      'pedidos','agenda','servicos','profissionais','produtos','categorias',
      'insumos','fornecedores','compras','perdas','promocoes','relatorios','reposicao'
    ]) AS m
    ON CONFLICT DO NOTHING;

    INSERT INTO public.role_permissions (role_id, tenant_id, modulo, ver, editar)
    VALUES
      (v_gerente, p_tenant_id, 'configuracoes', true, true),
      (v_gerente, p_tenant_id, 'equipe', true, true),
      (v_gerente, p_tenant_id, 'auditoria', true, false)
    ON CONFLICT DO NOTHING;
  END IF;

  IF v_caixa IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, tenant_id, modulo, ver, editar)
    VALUES
      (v_caixa, p_tenant_id, 'pdv', true, true),
      (v_caixa, p_tenant_id, 'caixa', true, true),
      (v_caixa, p_tenant_id, 'clientes', true, true),
      (v_caixa, p_tenant_id, 'agenda', true, true),
      (v_caixa, p_tenant_id, 'fidelidade', true, true)
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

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
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Apenas o dono pode alterar papéis.';
  END IF;

  IF p_nome IS NULL OR length(btrim(p_nome)) < 2 THEN
    RAISE EXCEPTION 'Informe um nome para o papel.';
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO public.custom_roles (tenant_id, nome, descricao, base_role)
    VALUES (p_tenant_id, btrim(p_nome), COALESCE(p_descricao, ''), p_base_role)
    RETURNING id INTO v_id;
  ELSE
    IF EXISTS (
      SELECT 1 FROM public.custom_roles
      WHERE id = v_id AND tenant_id = p_tenant_id AND is_system AND nome <> btrim(p_nome)
    ) THEN
      RAISE EXCEPTION 'Papel padrão não pode ser renomeado.';
    END IF;

    UPDATE public.custom_roles
    SET nome = btrim(p_nome),
        descricao = COALESCE(p_descricao, ''),
        base_role = p_base_role,
        updated_at = now()
    WHERE id = v_id AND tenant_id = p_tenant_id;
  END IF;

  DELETE FROM public.role_permissions WHERE role_id = v_id AND tenant_id = p_tenant_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_permissoes, '[]'::jsonb))
  LOOP
    IF (v_item->>'ver')::boolean OR (v_item->>'editar')::boolean THEN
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

CREATE OR REPLACE FUNCTION public.delete_custom_role(p_tenant_id uuid, p_role_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Apenas o dono pode excluir papéis.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.custom_roles WHERE id = p_role_id AND is_system) THEN
    RAISE EXCEPTION 'Papel padrão não pode ser excluído.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.tenant_members WHERE custom_role_id = p_role_id) THEN
    RAISE EXCEPTION 'Há membros usando este papel. Troque o papel deles antes.';
  END IF;

  DELETE FROM public.custom_roles WHERE id = p_role_id AND tenant_id = p_tenant_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_custom_roles()
RETURNS TABLE (
  id uuid, nome text, descricao text, base_role text, is_system boolean,
  membros bigint, permissoes jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT r.id, r.nome, r.descricao, r.base_role::text, r.is_system,
    (SELECT count(*) FROM public.tenant_members tm WHERE tm.custom_role_id = r.id),
    COALESCE(
      (SELECT jsonb_agg(jsonb_build_object('modulo', p.modulo, 'ver', p.ver, 'editar', p.editar)
                        ORDER BY p.modulo)
       FROM public.role_permissions p WHERE p.role_id = r.id),
      '[]'::jsonb)
  FROM public.custom_roles r
  JOIN public.tenant_members me ON me.tenant_id = r.tenant_id AND me.user_id = auth.uid()
  ORDER BY r.is_system DESC, r.nome;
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
    SELECT tenant_id FROM public.tenant_members
    WHERE user_id = auth.uid() AND role = 'owner'
  )
  ORDER BY u.email;
$$;

CREATE OR REPLACE FUNCTION public.set_member_role(p_member_id uuid, p_role_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM public.tenant_members WHERE id = p_member_id;

  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Membro não encontrado.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = v_tenant AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Apenas o dono pode trocar papéis.';
  END IF;

  UPDATE public.tenant_members SET custom_role_id = p_role_id WHERE id = p_member_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.minhas_permissoes()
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
    LIMIT 1
  )
  SELECT m.modulo, m.ver, m.editar
  FROM eu,
  LATERAL (
    SELECT p.modulo, p.ver, p.editar
    FROM public.role_permissions p
    WHERE p.role_id = eu.custom_role_id
    UNION ALL
    SELECT p.modulo, p.ver, p.editar
    FROM public.custom_roles r
    JOIN public.role_permissions p ON p.role_id = r.id
    WHERE r.tenant_id = eu.tenant_id AND r.base_role = eu.role AND eu.custom_role_id IS NULL
  ) m
  WHERE eu.role <> 'owner'
  UNION ALL
  SELECT m, true, true
  FROM eu, unnest(ARRAY[
    'dashboard','pdv','caixa','clientes','inativos','fidelidade','comissoes','pedidos',
    'agenda','servicos','profissionais','produtos','categorias','insumos','fornecedores',
    'compras','perdas','promocoes','relatorios','reposicao','configuracoes','equipe',
    'auditoria','seguranca','whatsapp','pagamentos','papeis'
  ]) AS m
  WHERE eu.role = 'owner';
$$;

CREATE OR REPLACE FUNCTION public.pode(p_modulo text, p_acao text DEFAULT 'ver')
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.minhas_permissoes()
    WHERE modulo = p_modulo
      AND CASE WHEN p_acao = 'editar' THEN editar ELSE ver END
  );
$$;

REVOKE ALL ON FUNCTION public.seed_default_roles(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seed_default_roles(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.save_custom_role(uuid, uuid, text, text, public.member_role, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_custom_role(uuid, uuid, text, text, public.member_role, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_custom_role(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_custom_role(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.list_custom_roles() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_custom_roles() TO authenticated;

REVOKE ALL ON FUNCTION public.listar_membros() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_membros() TO authenticated;

REVOKE ALL ON FUNCTION public.set_member_role(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_member_role(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.minhas_permissoes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.minhas_permissoes() TO authenticated;

REVOKE ALL ON FUNCTION public.pode(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pode(text, text) TO authenticated;
