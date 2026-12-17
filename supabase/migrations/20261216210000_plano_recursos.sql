-- Fase 1: recursos por plano (começa pelo Dashboard)
-- Corrigido: a base usa public.tenants, não public.lojas.

create table if not exists public.plano_recursos (
  recurso text primary key,
  area text not null,
  nome text not null,
  plano_minimo text not null check (plano_minimo in ('essencial', 'pro', 'scale'))
);

insert into public.plano_recursos (recurso, area, nome, plano_minimo) values
  ('dash.indicadores',   'dashboard', 'Indicadores do período',                'essencial'),
  ('dash.periodo',       'dashboard', 'Filtro de período',                     'essencial'),
  ('dash.categoria',     'dashboard', 'Faturamento por categoria',             'essencial'),
  ('dash.custos',        'dashboard', 'Custos, lucro bruto e margem bruta',    'pro'),
  ('dash.estoque',       'dashboard', 'Valor e unidades em estoque',           'pro'),
  ('dash.meta',          'dashboard', 'Meta de faturamento mensal',            'pro'),
  ('dash.atributo',      'dashboard', 'Faturamento por atributo',              'pro'),
  ('dash.fornecedor',    'dashboard', 'Faturamento e compras por fornecedor',  'pro'),
  ('dash.ranking',       'dashboard', 'Ranking de variações mais vendidas',    'pro'),
  ('dash.estoque_baixo', 'dashboard', 'Alerta de estoque baixo',               'pro'),
  ('dash.promocoes',     'dashboard', 'Painel de promoções ativas',            'pro')
on conflict (recurso) do update
  set area = excluded.area,
      nome = excluded.nome,
      plano_minimo = excluded.plano_minimo;

-- Plano contratado por loja. Uma linha por tenant.
create table if not exists public.tenant_planos (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  plano text not null default 'essencial' check (plano in ('essencial', 'pro', 'scale')),
  trial_fim timestamptz,
  atualizado_em timestamptz not null default now()
);

alter table public.tenant_planos enable row level security;

drop policy if exists tenant_planos_select on public.tenant_planos;
create policy tenant_planos_select on public.tenant_planos
  for select using (tenant_id in (select public.user_tenant_ids()));

-- Toda loja existente entra no Essencial, sem trial.
insert into public.tenant_planos (tenant_id, plano)
select t.id, 'essencial' from public.tenants t
on conflict (tenant_id) do nothing;

-- Plano efetivo: durante o trial vale o Pro (Scale fica bloqueado).
create or replace function public.meu_plano()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with minha as (
    select tp.plano, tp.trial_fim
    from public.tenant_planos tp
    where tp.tenant_id in (select public.user_tenant_ids())
    order by tp.atualizado_em desc
    limit 1
  )
  select jsonb_build_object(
    'plano', case
               when m.trial_fim is not null and m.trial_fim > now() then 'pro'
               else coalesce(m.plano, 'essencial')
             end,
    'contratado', coalesce(m.plano, 'essencial'),
    'trial', (m.trial_fim is not null and m.trial_fim > now()),
    'trial_fim', m.trial_fim
  )
  from (select * from minha union all select null::text, null::timestamptz limit 1) m
$$;

revoke all on function public.meu_plano() from public;
grant execute on function public.meu_plano() to authenticated;
