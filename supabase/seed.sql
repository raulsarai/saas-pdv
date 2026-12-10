DO $$
DECLARE
  v_user_id uuid := '11111111-1111-1111-1111-111111111111';
  v_tenant_id uuid := '22222222-2222-2222-2222-222222222222';
BEGIN
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) VALUES (
    v_user_id,
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'admin@minhaloja.com',
    extensions.crypt('123456', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"name":"Administrador"}'::jsonb,
    now(),
    now(),
    '', '', '', ''
  ) ON CONFLICT (id) DO NOTHING;

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, created_at, updated_at
  ) VALUES (
    v_user_id,
    v_user_id,
    jsonb_build_object('sub', v_user_id::text, 'email', 'admin@minhaloja.com'),
    'email',
    v_user_id::text,
    now(),
    now()
  ) ON CONFLICT DO NOTHING;

  INSERT INTO public.tenants (id, name, slug, slogan)
  VALUES (v_tenant_id, 'Minha Loja de Beleza', 'minha-loja-de-beleza', 'Precificação, estoque e vendas em um só lugar')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.store_settings (tenant_id)
  VALUES (v_tenant_id)
  ON CONFLICT (tenant_id) DO NOTHING;

  INSERT INTO public.tenant_members (tenant_id, user_id, role)
  VALUES (v_tenant_id, v_user_id, 'owner')
  ON CONFLICT (tenant_id, user_id) DO NOTHING;
END $$;
