-- Cria uma loja (tenant) com configurações iniciais e o dono já vinculado.
-- O usuário do dono precisa existir antes em Authentication > Users.
CREATE OR REPLACE FUNCTION public.provisionar_tenant(
  p_slug text,
  p_name text,
  p_owner_email text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_slug text := lower(trim(p_slug));
  v_user uuid;
  v_tenant uuid;
BEGIN
  IF v_slug !~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$' THEN
    RAISE EXCEPTION 'Slug inválido: use letras minúsculas, números e hífen';
  END IF;

  IF v_slug IN ('www', 'app', 'stage', 'staging', 'admin', 'api', 'mail', 'login') THEN
    RAISE EXCEPTION 'Slug reservado para o sistema: %', v_slug;
  END IF;

  SELECT id INTO v_user FROM auth.users WHERE lower(email) = lower(trim(p_owner_email));

  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Crie o usuário % em Authentication > Users antes de provisionar a loja', p_owner_email;
  END IF;

  INSERT INTO public.tenants (name, slug)
  VALUES (trim(p_name), v_slug)
  ON CONFLICT (slug) DO UPDATE SET name = public.tenants.name
  RETURNING id INTO v_tenant;

  INSERT INTO public.store_settings (tenant_id) VALUES (v_tenant) ON CONFLICT (tenant_id) DO NOTHING;

  INSERT INTO public.tenant_members (tenant_id, user_id, role)
  VALUES (v_tenant, v_user, 'owner')
  ON CONFLICT (tenant_id, user_id) DO NOTHING;

  RETURN v_tenant;
END;
$$;

REVOKE ALL ON FUNCTION public.provisionar_tenant(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.provisionar_tenant(text, text, text) TO service_role;
