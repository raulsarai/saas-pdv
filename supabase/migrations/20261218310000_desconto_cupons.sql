-- Desconto por loja (manual ou por cupom) e gestão de cupons.

alter table public.subscriptions
  add column if not exists desconto_pct numeric(5, 2),
  add column if not exists desconto_ate timestamptz,
  add column if not exists desconto_motivo text,
  add column if not exists desconto_cupom_id uuid;

do $$
begin
  alter table public.subscriptions
    add constraint subscriptions_desconto_pct_chk check (desconto_pct is null or (desconto_pct >= 0 and desconto_pct <= 100));
exception
  when duplicate_object then null;
end $$;

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  pct numeric(5, 2) not null check (pct >= 1 and pct <= 90),
  meses integer check (meses is null or (meses >= 1 and meses <= 24)),
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  max_uses integer check (max_uses is null or max_uses >= 1),
  uses integer not null default 0,
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now()
);

create unique index if not exists coupons_code_uidx on public.coupons (lower(code));

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (coupon_id, tenant_id)
);

alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
revoke all on public.coupons from anon, authenticated;
revoke all on public.coupon_redemptions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Cupom: validar e resgatar (somente servidor).
-- ---------------------------------------------------------------------------
create or replace function public.cupom_validar(p_codigo text, p_tenant_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.coupons;
  s public.subscriptions;
begin
  select * into c from public.coupons where lower(code) = lower(btrim(coalesce(p_codigo, '')));

  if not found or not c.active then
    raise exception 'Cupom inválido';
  end if;

  if c.valid_from > now() or (c.valid_until is not null and c.valid_until < now()) then
    raise exception 'Cupom fora do prazo de validade';
  end if;

  if c.max_uses is not null and c.uses >= c.max_uses then
    raise exception 'Cupom esgotado';
  end if;

  if exists (select 1 from public.coupon_redemptions r where r.coupon_id = c.id and r.tenant_id = p_tenant_id) then
    raise exception 'Este cupom já foi usado por esta loja';
  end if;

  select * into s from public.subscriptions where tenant_id = p_tenant_id;

  if found and coalesce(s.desconto_pct, 0) > 0 and (s.desconto_ate is null or s.desconto_ate > now()) then
    raise exception 'Esta loja já tem um desconto ativo';
  end if;

  return jsonb_build_object('id', c.id, 'codigo', c.code, 'pct', c.pct, 'meses', c.meses);
end;
$$;

create or replace function public.cupom_resgatar(p_codigo text, p_tenant_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_info jsonb;
  v_id uuid;
  v_pct numeric;
  v_meses integer;
  v_codigo text;
begin
  v_info := public.cupom_validar(p_codigo, p_tenant_id);
  v_id := (v_info ->> 'id')::uuid;
  v_pct := (v_info ->> 'pct')::numeric;
  v_meses := (v_info ->> 'meses')::integer;
  v_codigo := v_info ->> 'codigo';

  update public.coupons
  set uses = uses + 1
  where id = v_id and (max_uses is null or uses < max_uses);

  if not found then
    raise exception 'Cupom esgotado';
  end if;

  insert into public.coupon_redemptions (coupon_id, tenant_id) values (v_id, p_tenant_id);

  update public.subscriptions
  set desconto_pct = v_pct,
      desconto_ate = case when v_meses is null then null else now() + make_interval(months => v_meses) end,
      desconto_motivo = 'Cupom ' || v_codigo,
      desconto_cupom_id = v_id,
      updated_at = now()
  where tenant_id = p_tenant_id;

  return v_info;
end;
$$;

revoke execute on function public.cupom_validar(text, uuid) from public, anon, authenticated;
revoke execute on function public.cupom_resgatar(text, uuid) from public, anon, authenticated;
grant execute on function public.cupom_validar(text, uuid) to service_role;
grant execute on function public.cupom_resgatar(text, uuid) to service_role;

-- Descontos com prazo vencido (o cron devolve o valor cheio no Asaas).
create or replace function public.billing_descontos_vencidos()
returns table (tenant_id uuid, gateway_subscription_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.tenant_id, s.gateway_subscription_id
  from public.subscriptions s
  where coalesce(s.desconto_pct, 0) > 0
    and s.desconto_ate is not null
    and s.desconto_ate < now();
$$;

revoke execute on function public.billing_descontos_vencidos() from public, anon, authenticated;
grant execute on function public.billing_descontos_vencidos() to service_role;

-- ---------------------------------------------------------------------------
-- Painel: cupons.
-- ---------------------------------------------------------------------------
create or replace function public.admin_cupons()
returns table (
  id uuid,
  codigo text,
  pct numeric,
  meses integer,
  valido_ate timestamptz,
  max_usos integer,
  usos integer,
  ativo boolean,
  nota text,
  criado_em timestamptz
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
  select c.id, c.code, c.pct, c.meses, c.valid_until, c.max_uses, c.uses, c.active, c.note, c.created_at
  from public.coupons c
  order by c.created_at desc;
end;
$$;

create or replace function public.admin_cupom_criar(
  p_codigo text,
  p_pct numeric,
  p_meses integer,
  p_valido_ate timestamptz,
  p_max_usos integer,
  p_nota text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_codigo text := upper(btrim(coalesce(p_codigo, '')));
  v_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  if v_codigo !~ '^[A-Z0-9_-]{3,30}$' then
    raise exception 'Código inválido: use de 3 a 30 letras, números, hífen ou sublinhado';
  end if;

  insert into public.coupons (code, pct, meses, valid_until, max_uses, note)
  values (v_codigo, p_pct, p_meses, p_valido_ate, p_max_usos, nullif(btrim(coalesce(p_nota, '')), ''))
  returning id into v_id;

  perform public.admin_registrar('criar_cupom', null, jsonb_build_object('codigo', v_codigo, 'pct', p_pct, 'meses', p_meses));

  return v_id;
exception
  when unique_violation then
    raise exception 'Já existe um cupom com esse código';
end;
$$;

create or replace function public.admin_cupom_alternar(p_id uuid, p_ativo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  update public.coupons set active = p_ativo where id = p_id;

  if not found then
    raise exception 'Cupom não encontrado';
  end if;

  perform public.admin_registrar(case when p_ativo then 'ativar_cupom' else 'desativar_cupom' end, null, jsonb_build_object('cupom', p_id));
end;
$$;

revoke execute on function public.admin_cupons() from public, anon;
revoke execute on function public.admin_cupom_criar(text, numeric, integer, timestamptz, integer, text) from public, anon;
revoke execute on function public.admin_cupom_alternar(uuid, boolean) from public, anon;
grant execute on function public.admin_cupons() to authenticated;
grant execute on function public.admin_cupom_criar(text, numeric, integer, timestamptz, integer, text) to authenticated;
grant execute on function public.admin_cupom_alternar(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- MRR passa a considerar o desconto ativo; a lista de lojas mostra o desconto.
-- ---------------------------------------------------------------------------
drop function if exists public.admin_clientes();

create function public.admin_clientes()
returns table (
  tenant_id uuid,
  loja text,
  slug text,
  email_dono text,
  plano text,
  status text,
  ciclo text,
  forma_pagamento text,
  trial_fim timestamptz,
  periodo_fim timestamptz,
  mrr numeric,
  cancelamento_agendado boolean,
  criado_em timestamptz,
  ultimo_pagamento timestamptz,
  inativa_em timestamptz,
  desconto_pct numeric,
  desconto_ate timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_staff() then
    raise exception 'Acesso negado';
  end if;

  return query
  select t.id, t.name, t.slug, u.email::text, s.plan_id, s.status::text, s.cycle, s.payment_method,
         s.trial_ends_at, s.current_period_end,
         case when s.status = 'active'
              then round(
                coalesce(s.list_monthly_amount - s.commitment_discount_monthly,
                         case when s.cycle = 'YEARLY' then p.preco_anual_mensal else p.preco_mensal end)
                * (1 - (case when coalesce(s.desconto_pct, 0) > 0 and (s.desconto_ate is null or s.desconto_ate > now())
                             then s.desconto_pct else 0 end) / 100),
                2)
              else 0 end,
         s.cancel_at_period_end, t.created_at,
         (select max(i.paid_at) from public.billing_invoices i
           where i.tenant_id = t.id and i.status in ('confirmed', 'received')),
         t.inactive_at,
         case when coalesce(s.desconto_pct, 0) > 0 and (s.desconto_ate is null or s.desconto_ate > now())
              then s.desconto_pct else 0::numeric end,
         s.desconto_ate
  from public.tenants t
  join public.subscriptions s on s.tenant_id = t.id
  join public.plans p on p.id = s.plan_id
  left join auth.users u on u.id = t.owner_user_id
  order by t.created_at desc;
end;
$$;

revoke execute on function public.admin_clientes() from public, anon;
grant execute on function public.admin_clientes() to authenticated;

create or replace function public.admin_metricas()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_mrr numeric;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  select coalesce(sum(
    case when s.status = 'active'
         then round(
           coalesce(s.list_monthly_amount - s.commitment_discount_monthly,
                    case when s.cycle = 'YEARLY' then p.preco_anual_mensal else p.preco_mensal end)
           * (1 - (case when coalesce(s.desconto_pct, 0) > 0 and (s.desconto_ate is null or s.desconto_ate > now())
                        then s.desconto_pct else 0 end) / 100),
           2)
         else 0 end), 0)
    into v_mrr
  from public.subscriptions s join public.plans p on p.id = s.plan_id;

  return jsonb_build_object(
    'lojas', (select count(*) from public.subscriptions where status <> 'exempt'),
    'em_trial', (select count(*) from public.subscriptions where status = 'trialing'),
    'ativas', (select count(*) from public.subscriptions where status = 'active'),
    'inadimplentes', (select count(*) from public.subscriptions where status = 'past_due'),
    'canceladas', (select count(*) from public.subscriptions where status = 'canceled'),
    'cancelamento_agendado', (select count(*) from public.subscriptions where cancel_at_period_end),
    'mrr', v_mrr,
    'arr', v_mrr * 12
  );
end;
$$;

-- A tela de assinatura passa a saber do desconto ativo.
create or replace function public.minha_assinatura(p_tenant_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_assinatura public.subscriptions;
  v_plano public.plans;
  v_usados integer;
  v_estagio jsonb;
  v_desconto boolean;
begin
  if not exists (
    select 1 from public.tenant_members
    where tenant_id = p_tenant_id and user_id = auth.uid()
  ) then
    raise exception 'Acesso negado ao tenant informado';
  end if;

  select * into v_assinatura from public.subscriptions where tenant_id = p_tenant_id;
  select * into v_plano from public.plans where id = public.plano_efetivo_interno(p_tenant_id);
  select usados into v_usados from public.vagas_operadores(p_tenant_id);
  v_estagio := public.estagio_cobranca(p_tenant_id);
  v_desconto := coalesce(v_assinatura.desconto_pct, 0) > 0
                and (v_assinatura.desconto_ate is null or v_assinatura.desconto_ate > now());

  return jsonb_build_object(
    'plano', jsonb_build_object(
      'id', v_plano.id,
      'nome', v_plano.nome,
      'precoMensal', v_plano.preco_mensal,
      'precoAnualMensal', v_plano.preco_anual_mensal,
      'limiteOperadores', v_plano.limite_operadores,
      'modulos', v_plano.modulos
    ),
    'status', v_assinatura.status,
    'emTeste', (v_assinatura.status = 'trialing' and v_assinatura.trial_ends_at > now()),
    'planoEscolhido', v_assinatura.plan_id,
    'trialFim', v_assinatura.trial_ends_at,
    'periodoFim', v_assinatura.current_period_end,
    'diasRestantes', case
      when v_assinatura.status = 'trialing'
        then greatest(0, ceil(extract(epoch from (v_assinatura.trial_ends_at - now())) / 86400))::integer
      when v_assinatura.current_period_end is not null
        then greatest(0, ceil(extract(epoch from (v_assinatura.current_period_end - now())) / 86400))::integer
      else null
    end,
    'regular', public.assinatura_regular(p_tenant_id),
    'estagio', v_estagio ->> 'estagio',
    'diasAtraso', (v_estagio ->> 'dias_atraso')::integer,
    'atrasoDesde', v_assinatura.past_due_since,
    'descontoPct', case when v_desconto then v_assinatura.desconto_pct else 0 end,
    'descontoAte', case when v_desconto then v_assinatura.desconto_ate else null end,
    'operadoresUsados', v_usados,
    'operadoresLimite', v_plano.limite_operadores,
    'cancelamentoAgendado', v_assinatura.cancel_at_period_end
  );
end;
$$;
