-- Rode no SQL Editor do Supabase (projeto de produção ou de stage), depois de criar os usuários em
-- Authentication > Users (Add user, com "Auto Confirm User" marcado).

-- 1) Loja de testes (use um e-mail que não seja dono de outra loja)
select public.provisionar_tenant('teste', 'Loja Teste (stage)', 'TROQUE_PELO_EMAIL_DO_STAGE');

-- 2) Segundo cliente
select public.provisionar_tenant('willians', 'Borracharia Willians', 'TROQUE_PELO_EMAIL_DO_WILLIANS');

-- 3) Conferência
select t.slug, t.name, m.role, u.email
from public.tenants t
join public.tenant_members m on m.tenant_id = t.id
join auth.users u on u.id = m.user_id
order by t.created_at;

-- 4) Teste de isolamento: o usuário da Willians só pode enxergar dados da própria loja.
--    Troque o UUID pelo id do usuário (Authentication > Users). Deve retornar apenas a loja dele.
begin;
select set_config('request.jwt.claims', json_build_object('sub', 'UUID_DO_USUARIO_DA_WILLIANS', 'role', 'authenticated')::text, true);
set local role authenticated;
select id, slug from public.tenants;
select count(*) as produtos_visiveis from public.products;
rollback;
