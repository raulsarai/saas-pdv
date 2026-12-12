-- Dados públicos de marca para a tela de login (antes da autenticação)

CREATE OR REPLACE FUNCTION public.branding_publico()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'empresa', COALESCE(s.app_config -> 'empresa', '{}'::jsonb),
    'aparencia', COALESCE(s.app_config -> 'aparencia', '{}'::jsonb),
    'login', COALESCE(s.login_config, '{}'::jsonb)
  )
  FROM public.store_settings s
  ORDER BY s.tenant_id
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.branding_publico() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.branding_publico() TO anon, authenticated;
