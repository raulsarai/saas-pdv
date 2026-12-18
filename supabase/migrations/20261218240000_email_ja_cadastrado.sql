-- Consulta usada pelo cadastro para avisar, enquanto a pessoa digita, que o e-mail já tem loja.

create or replace function public.email_ja_cadastrado(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.users where lower(email) = lower(trim(p_email)))
      or exists (select 1 from public.tenants where lower(email) = lower(trim(p_email)));
$$;

revoke execute on function public.email_ja_cadastrado(text) from public, anon, authenticated;
grant execute on function public.email_ja_cadastrado(text) to service_role;
