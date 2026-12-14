-- Identidade visual do login de uma loja, escolhida pelo endereço /<slug>/login
CREATE OR REPLACE FUNCTION public.branding_publico_loja(p_slug text)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'empresa',
      COALESCE(s.app_config -> 'empresa', '{}'::jsonb)
      || jsonb_build_object('nome', COALESCE(NULLIF(s.app_config -> 'empresa' ->> 'nome', ''), t.name)),
    'aparencia', COALESCE(s.app_config -> 'aparencia', '{}'::jsonb),
    'login', COALESCE(s.login_config, '{}'::jsonb)
  )
  FROM public.tenants t
  LEFT JOIN public.store_settings s ON s.tenant_id = t.id
  WHERE t.slug = lower(p_slug)
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.branding_publico_loja(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.branding_publico_loja(text) TO anon, authenticated;

-- Slugs de loja não podem coincidir com rotas do sistema (o endereço da loja é /<slug>/login)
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

  IF v_slug IN ('www', 'app', 'stage', 'staging', 'admin', 'api', 'mail', 'login', 'public', 'dashboard', 'relatorios', 'pdv', 'caixa', 'clientes', 'fidelidade', 'comissoes', 'agenda', 'produtos', 'categorias', 'insumos', 'fornecedores', 'compras', 'perdas', 'promocoes', 'configuracoes', 'pedidos-catalogo', 'catalogo', 'agendar', 'agendamento', 'recuperar-senha', 'redefinir-senha') THEN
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
