-- Equipe: listar membros, convidar por e-mail, trocar papel e remover

CREATE OR REPLACE FUNCTION public.list_team_members(p_tenant_id uuid)
RETURNS TABLE (user_id uuid, email text, role public.member_role, joined_at timestamptz)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT tm.user_id, u.email::text, tm.role, tm.created_at
  FROM public.tenant_members tm
  JOIN auth.users u ON u.id = tm.user_id
  WHERE tm.tenant_id = p_tenant_id
    AND EXISTS (
      SELECT 1 FROM public.tenant_members atual
      WHERE atual.tenant_id = p_tenant_id AND atual.user_id = auth.uid()
    )
  ORDER BY
    CASE tm.role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END,
    tm.created_at;
$$;

CREATE OR REPLACE FUNCTION public.invite_team_member(
  p_tenant_id uuid,
  p_email text,
  p_role public.member_role
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Somente o proprietário pode convidar membros';
  END IF;

  SELECT id INTO v_user_id FROM auth.users WHERE lower(email) = lower(trim(p_email));

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Nenhuma conta com este e-mail. Peça para a pessoa criar a conta primeiro.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.tenant_members WHERE tenant_id = p_tenant_id AND user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'Esta pessoa já faz parte da equipe';
  END IF;

  INSERT INTO public.tenant_members (tenant_id, user_id, role)
  VALUES (p_tenant_id, v_user_id, p_role);

  RETURN v_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_team_member_role(
  p_tenant_id uuid,
  p_user_id uuid,
  p_role public.member_role
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_owners integer;
  v_atual public.member_role;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Somente o proprietário pode alterar papéis';
  END IF;

  SELECT role INTO v_atual
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Membro não encontrado';
  END IF;

  IF v_atual = 'owner' AND p_role <> 'owner' THEN
    SELECT count(*) INTO v_owners
    FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND role = 'owner';

    IF v_owners <= 1 THEN
      RAISE EXCEPTION 'A loja precisa de pelo menos um proprietário';
    END IF;
  END IF;

  UPDATE public.tenant_members SET role = p_role
  WHERE tenant_id = p_tenant_id AND user_id = p_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_team_member(
  p_tenant_id uuid,
  p_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_owners integer;
  v_atual public.member_role;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Somente o proprietário pode remover membros';
  END IF;

  SELECT role INTO v_atual
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Membro não encontrado';
  END IF;

  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Você não pode remover a si mesmo';
  END IF;

  IF v_atual = 'owner' THEN
    SELECT count(*) INTO v_owners
    FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND role = 'owner';

    IF v_owners <= 1 THEN
      RAISE EXCEPTION 'A loja precisa de pelo menos um proprietário';
    END IF;
  END IF;

  DELETE FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.list_team_members(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.invite_team_member(uuid, text, public.member_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_team_member_role(uuid, uuid, public.member_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_team_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_team_members(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.invite_team_member(uuid, text, public.member_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_team_member_role(uuid, uuid, public.member_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_team_member(uuid, uuid) TO authenticated;
