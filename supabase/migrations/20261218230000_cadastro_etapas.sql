-- Cadastro em etapas: ramo, dados do dono, verificações, origem do lead.

alter table public.tenants
  add column if not exists business_type text,
  add column if not exists business_segment text,
  add column if not exists owner_name text,
  add column if not exists phone_verified_at timestamptz,
  add column if not exists owner_email_verified_at timestamptz,
  add column if not exists referral_source text,
  add column if not exists referral_detail text;

alter table public.tenants drop constraint if exists tenants_business_type_check;
alter table public.tenants
  add constraint tenants_business_type_check
  check (business_type is null or business_type in ('comercio', 'servico', 'ambos'));

-- Um telefone verificado só pode pertencer a uma loja (evita trials repetidos).
create unique index if not exists tenants_phone_verified_uniq
  on public.tenants (phone)
  where phone_verified_at is not null;

create table if not exists public.signup_otps (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  verified_at timestamptz,
  ip text,
  created_at timestamptz not null default now()
);

create index if not exists idx_signup_otps_phone
  on public.signup_otps (phone, created_at desc);

-- Sem políticas: só o servidor (service_role) acessa.
alter table public.signup_otps enable row level security;

-- Origem dos leads para o painel da plataforma.
create or replace function public.admin_leads_origem()
returns table (
  origem text,
  utm_origem text,
  cadastros bigint,
  em_trial bigint,
  ativos bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  return query
  select coalesce(t.referral_source, 'nao_informado'),
         coalesce(t.signup_source ->> 'utm_source', 'direto'),
         count(*),
         count(*) filter (where s.status = 'trialing'),
         count(*) filter (where s.status = 'active')
  from public.tenants t
  join public.subscriptions s on s.tenant_id = t.id
  group by 1, 2
  order by 3 desc;
end;
$$;

revoke execute on function public.admin_leads_origem() from public, anon;
grant execute on function public.admin_leads_origem() to authenticated;
