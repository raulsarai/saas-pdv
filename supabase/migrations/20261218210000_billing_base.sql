-- Base de cobrança: cadastro, faturas, fidelidade, cancelamento e painel da plataforma.
-- Convenções existentes mantidas: cycle = 'MONTHLY' | 'YEARLY'; status = enum subscription_status.
-- Anual + PIX      = uma cobrança única (preco_anual_mensal x 12).
-- Anual + cartão   = assinatura mensal (preco_anual_mensal) com fidelidade de 12 meses.

-- 1) Administradores da plataforma ------------------------------------------------
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);
alter table public.platform_admins enable row level security;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

-- 2) Colunas novas ---------------------------------------------------------------
alter table public.subscriptions
  add column if not exists payment_method text,
  add column if not exists list_monthly_amount numeric,
  add column if not exists commitment_ends_at timestamptz,
  add column if not exists commitment_discount_monthly numeric not null default 0,
  add column if not exists first_paid_at timestamptz,
  add column if not exists past_due_since timestamptz,
  add column if not exists grace_ends_at timestamptz,
  add column if not exists canceled_at timestamptz,
  add column if not exists cancel_reason text;

alter table public.subscriptions
  drop constraint if exists subscriptions_payment_method_check;
alter table public.subscriptions
  add constraint subscriptions_payment_method_check
  check (payment_method is null or payment_method in ('PIX', 'CREDIT_CARD'));

alter table public.tenants
  add column if not exists owner_user_id uuid references auth.users(id) on delete set null,
  add column if not exists terms_version text,
  add column if not exists terms_accepted_at timestamptz,
  add column if not exists signup_source jsonb not null default '{}'::jsonb;

-- 3) Faturas ---------------------------------------------------------------------
create table if not exists public.billing_invoices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  gateway_payment_id text not null unique,
  gateway_subscription_id text,
  kind text not null default 'subscription'
    check (kind in ('subscription', 'cancellation_fee')),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'received', 'overdue', 'refunded', 'canceled')),
  billing_type text,
  amount numeric not null,
  list_amount numeric,
  discount_amount numeric not null default 0,
  due_date date,
  paid_at timestamptz,
  invoice_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_billing_invoices_tenant
  on public.billing_invoices (tenant_id, due_date desc);
create index if not exists idx_billing_invoices_status
  on public.billing_invoices (status, due_date);

alter table public.billing_invoices enable row level security;

drop policy if exists billing_invoices_leitura on public.billing_invoices;
create policy billing_invoices_leitura on public.billing_invoices
  for select to authenticated
  using (
    public.is_platform_admin()
    or exists (
      select 1 from public.tenant_members m
      where m.tenant_id = billing_invoices.tenant_id
        and m.user_id = (select auth.uid())
        and m.role = 'owner'
    )
  );

-- 4) Preço único (fonte da verdade) ----------------------------------------------
create or replace function public.calcular_preco_plano(p_plano text, p_ciclo text, p_forma text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pl public.plans;
begin
  if p_ciclo not in ('MONTHLY', 'YEARLY') then
    raise exception 'Ciclo inválido';
  end if;
  if p_forma not in ('PIX', 'CREDIT_CARD') then
    raise exception 'Forma de pagamento inválida';
  end if;

  select * into pl from public.plans where id = p_plano and ativo;
  if not found then
    raise exception 'Plano não encontrado';
  end if;

  if p_ciclo = 'MONTHLY' then
    return jsonb_build_object(
      'tipo', 'assinatura_mensal',
      'valor_cobranca', pl.preco_mensal,
      'valor_lista_mensal', pl.preco_mensal,
      'desconto_mensal', 0,
      'meses', null,
      'total_periodo', pl.preco_mensal
    );
  end if;

  if p_forma = 'PIX' then
    return jsonb_build_object(
      'tipo', 'cobranca_unica',
      'valor_cobranca', pl.preco_anual_mensal * 12,
      'valor_lista_mensal', pl.preco_mensal,
      'desconto_mensal', pl.preco_mensal - pl.preco_anual_mensal,
      'meses', 12,
      'total_periodo', pl.preco_anual_mensal * 12
    );
  end if;

  return jsonb_build_object(
    'tipo', 'assinatura_mensal_fidelidade',
    'valor_cobranca', pl.preco_anual_mensal,
    'valor_lista_mensal', pl.preco_mensal,
    'desconto_mensal', pl.preco_mensal - pl.preco_anual_mensal,
    'meses', 12,
    'total_periodo', pl.preco_anual_mensal * 12
  );
end;
$$;

-- 5) Cancelamento: cálculo e registro --------------------------------------------
create or replace function public.calcular_cancelamento(p_tenant_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.subscriptions;
  v_pagas integer;
  v_total_pago numeric;
  v_dias numeric;
  v_meses integer;
  v_desc numeric;
begin
  if not (
    public.is_platform_admin()
    or exists (
      select 1 from public.tenant_members m
      where m.tenant_id = p_tenant_id and m.user_id = auth.uid() and m.role = 'owner'
    )
  ) then
    raise exception 'Acesso negado';
  end if;

  select * into s from public.subscriptions where tenant_id = p_tenant_id;
  if not found then
    raise exception 'Assinatura não encontrada';
  end if;

  select count(*), coalesce(sum(amount), 0)
    into v_pagas, v_total_pago
  from public.billing_invoices
  where tenant_id = p_tenant_id
    and kind = 'subscription'
    and status in ('confirmed', 'received');

  if s.status in ('trialing', 'exempt') or v_pagas = 0 or s.first_paid_at is null then
    return jsonb_build_object(
      'tipo', 'sem_custo', 'valor_cobrar', 0, 'valor_reembolsar', 0,
      'meses_usados', 0, 'desconto_mensal', 0
    );
  end if;

  v_dias := extract(epoch from (now() - s.first_paid_at)) / 86400;

  if v_dias <= 7 then
    return jsonb_build_object(
      'tipo', 'arrependimento', 'valor_cobrar', 0, 'valor_reembolsar', v_total_pago,
      'meses_usados', v_pagas, 'desconto_mensal', 0
    );
  end if;

  if s.cycle = 'YEARLY' and s.payment_method = 'CREDIT_CARD'
     and s.commitment_ends_at is not null and s.commitment_ends_at > now() then
    v_desc := coalesce(s.commitment_discount_monthly, 0);
    return jsonb_build_object(
      'tipo', 'devolucao_desconto',
      'valor_cobrar', round(v_pagas * v_desc, 2),
      'valor_reembolsar', 0,
      'meses_usados', v_pagas,
      'desconto_mensal', v_desc
    );
  end if;

  if s.cycle = 'YEARLY' and s.payment_method = 'PIX'
     and s.current_period_end is not null and s.current_period_end > now() then
    v_meses := least(12, greatest(1, ceil(v_dias / 30.4375)::integer));
    return jsonb_build_object(
      'tipo', 'reembolso_proporcional',
      'valor_cobrar', 0,
      'valor_reembolsar', greatest(0, round(v_total_pago - v_meses * coalesce(s.list_monthly_amount, 0), 2)),
      'meses_usados', v_meses,
      'desconto_mensal', coalesce(s.commitment_discount_monthly, 0)
    );
  end if;

  return jsonb_build_object(
    'tipo', 'sem_custo', 'valor_cobrar', 0, 'valor_reembolsar', 0,
    'meses_usados', v_pagas, 'desconto_mensal', 0
  );
end;
$$;

create or replace function public.registrar_cancelamento(p_tenant_id uuid, p_motivo text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_calc jsonb;
begin
  if not exists (
    select 1 from public.tenant_members m
    where m.tenant_id = p_tenant_id and m.user_id = auth.uid() and m.role = 'owner'
  ) then
    raise exception 'Somente o proprietário cancela a assinatura';
  end if;

  v_calc := public.calcular_cancelamento(p_tenant_id);

  update public.subscriptions
  set cancel_at_period_end = true,
      canceled_at = now(),
      cancel_reason = nullif(trim(coalesce(p_motivo, '')), ''),
      updated_at = now()
  where tenant_id = p_tenant_id;

  insert into public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  values (p_tenant_id, auth.uid(), 'subscription.cancel_requested', 'subscription', p_tenant_id,
          jsonb_build_object('motivo', p_motivo, 'calculo', v_calc));

  return v_calc;
end;
$$;

-- 6) Registro de faturas pelo webhook (somente service_role) ---------------------
create or replace function public.registrar_fatura(
  p_tenant_id uuid,
  p_payment_id text,
  p_subscription_id text,
  p_status text,
  p_billing_type text,
  p_amount numeric,
  p_due_date date,
  p_paid_at timestamptz,
  p_invoice_url text,
  p_kind text default 'subscription'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lista numeric;
  v_desc numeric;
begin
  select list_monthly_amount, commitment_discount_monthly
    into v_lista, v_desc
  from public.subscriptions where tenant_id = p_tenant_id;

  insert into public.billing_invoices (
    tenant_id, gateway_payment_id, gateway_subscription_id, kind, status,
    billing_type, amount, list_amount, discount_amount, due_date, paid_at, invoice_url
  )
  values (
    p_tenant_id, p_payment_id, p_subscription_id, p_kind, p_status,
    p_billing_type, p_amount, v_lista, coalesce(v_desc, 0), p_due_date, p_paid_at, p_invoice_url
  )
  on conflict (gateway_payment_id) do update
  set status = excluded.status,
      billing_type = coalesce(excluded.billing_type, public.billing_invoices.billing_type),
      paid_at = coalesce(excluded.paid_at, public.billing_invoices.paid_at),
      invoice_url = coalesce(excluded.invoice_url, public.billing_invoices.invoice_url),
      updated_at = now();

  if p_status in ('confirmed', 'received') then
    update public.subscriptions
    set first_paid_at = coalesce(first_paid_at, coalesce(p_paid_at, now())),
        past_due_since = null,
        grace_ends_at = null
    where tenant_id = p_tenant_id;
  end if;
end;
$$;

-- 7) Cadastro self-service (somente service_role) --------------------------------
create or replace function public.criar_conta_loja(
  p_email text,
  p_nome_loja text,
  p_plano text,
  p_termos_versao text,
  p_origem jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservados text[] := array[
    'www','app','stage','staging','admin','api','mail','login','public','dashboard','relatorios',
    'pdv','caixa','clientes','fidelidade','comissoes','agenda','produtos','categorias','insumos',
    'fornecedores','compras','perdas','promocoes','configuracoes','pedidos-catalogo','catalogo',
    'agendar','agendamento','recuperar-senha','redefinir-senha','cadastro','escolher-plano'
  ];
  v_base text;
  v_slug text;
  v_i integer := 0;
  v_user uuid;
  v_tenant uuid;
begin
  if coalesce(trim(p_nome_loja), '') = '' then
    raise exception 'Informe o nome da loja';
  end if;
  if coalesce(trim(p_termos_versao), '') = '' then
    raise exception 'É necessário aceitar os termos de uso';
  end if;
  if not exists (select 1 from public.plans where id = p_plano and ativo) then
    raise exception 'Plano inválido';
  end if;

  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then
    raise exception 'Usuário não encontrado';
  end if;

  v_base := lower(translate(trim(p_nome_loja),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'));
  v_base := regexp_replace(v_base, '[^a-z0-9]+', '-', 'g');
  v_base := trim(both '-' from left(trim(both '-' from v_base), 30));
  if length(v_base) < 3 then
    v_base := 'loja';
  end if;

  loop
    v_slug := case when v_i = 0 then v_base else v_base || '-' || v_i end;
    exit when not exists (select 1 from public.tenants where slug = v_slug)
          and not (v_slug = any (v_reservados));
    v_i := v_i + 1;
    if v_i > 200 then
      raise exception 'Não foi possível gerar o endereço da loja';
    end if;
  end loop;

  v_tenant := public.provisionar_tenant(v_slug, trim(p_nome_loja), p_email);

  update public.tenants
  set owner_user_id = v_user,
      terms_version = trim(p_termos_versao),
      terms_accepted_at = now(),
      signup_source = coalesce(p_origem, '{}'::jsonb)
  where id = v_tenant;

  update public.subscriptions
  set plan_id = p_plano, updated_at = now()
  where tenant_id = v_tenant and status = 'trialing';

  return jsonb_build_object('tenant_id', v_tenant, 'slug', v_slug);
end;
$$;

-- 8) Trial vencido sem assinatura (para o cron) ----------------------------------
create or replace function public.expirar_trials(p_tolerancia_dias integer default 3)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_qtd integer;
begin
  update public.subscriptions
  set status = 'past_due',
      past_due_since = trial_ends_at,
      grace_ends_at = trial_ends_at + make_interval(days => p_tolerancia_dias),
      updated_at = now()
  where status = 'trialing'
    and trial_ends_at is not null
    and trial_ends_at < now()
    and gateway_subscription_id is null;

  get diagnostics v_qtd = row_count;
  return v_qtd;
end;
$$;

-- 9) Painel da plataforma ---------------------------------------------------------
create or replace function public.admin_clientes()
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
  ultimo_pagamento timestamptz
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
  select t.id, t.name, t.slug, u.email::text, s.plan_id, s.status::text, s.cycle, s.payment_method,
         s.trial_ends_at, s.current_period_end,
         case when s.status = 'active'
              then coalesce(s.list_monthly_amount - s.commitment_discount_monthly,
                            case when s.cycle = 'YEARLY' then p.preco_anual_mensal else p.preco_mensal end)
              else 0 end,
         s.cancel_at_period_end, t.created_at,
         (select max(i.paid_at) from public.billing_invoices i
           where i.tenant_id = t.id and i.status in ('confirmed', 'received'))
  from public.tenants t
  join public.subscriptions s on s.tenant_id = t.id
  join public.plans p on p.id = s.plan_id
  left join auth.users u on u.id = t.owner_user_id
  order by t.created_at desc;
end;
$$;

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
         then coalesce(s.list_monthly_amount - s.commitment_discount_monthly,
                       case when s.cycle = 'YEARLY' then p.preco_anual_mensal else p.preco_mensal end)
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

-- 10) Permissões ------------------------------------------------------------------
revoke execute on function public.provisionar_tenant(text, text, text) from public, anon, authenticated;

revoke execute on function public.is_platform_admin() from public, anon;
revoke execute on function public.calcular_preco_plano(text, text, text) from public;
revoke execute on function public.calcular_cancelamento(uuid) from public, anon;
revoke execute on function public.registrar_cancelamento(uuid, text) from public, anon;
revoke execute on function public.registrar_fatura(uuid, text, text, text, text, numeric, date, timestamptz, text, text) from public, anon, authenticated;
revoke execute on function public.criar_conta_loja(text, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.expirar_trials(integer) from public, anon, authenticated;
revoke execute on function public.admin_clientes() from public, anon;
revoke execute on function public.admin_metricas() from public, anon;

grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.calcular_preco_plano(text, text, text) to anon, authenticated;
grant execute on function public.calcular_cancelamento(uuid) to authenticated;
grant execute on function public.registrar_cancelamento(uuid, text) to authenticated;
grant execute on function public.admin_clientes() to authenticated;
grant execute on function public.admin_metricas() to authenticated;

-- 11) plano_limites sem RLS --------------------------------------------------------
alter table public.plano_limites enable row level security;
drop policy if exists plano_limites_leitura on public.plano_limites;
create policy plano_limites_leitura on public.plano_limites
  for select to anon, authenticated using (true);
