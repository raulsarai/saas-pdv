-- Inteligência de leads: captura de atribuição, CRM leve, prospects e consultas do painel.

-- ===========================================================================
-- 1. Tabelas
-- ===========================================================================
create table if not exists public.lead_events (
  id bigint generated always as identity primary key,
  visitor_id text not null check (char_length(visitor_id) between 8 and 64),
  event_name text not null check (event_name in ('page_view', 'form_start', 'form_submit', 'plan_view', 'checkout_open')),
  page_path text,
  referrer_host text,
  utm jsonb not null default '{}'::jsonb,
  device jsonb not null default '{}'::jsonb,
  tenant_id uuid references public.tenants(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists lead_events_data_idx on public.lead_events (created_at);
create index if not exists lead_events_evento_idx on public.lead_events (event_name, created_at);
create index if not exists lead_events_visitante_idx on public.lead_events (visitor_id);
create index if not exists lead_events_tenant_idx on public.lead_events (tenant_id) where tenant_id is not null;

-- Contatos que ainda não criaram conta (cadastro manual, indicação, webhook de formulários).
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 2 and 120),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telefone text check (telefone is null or telefone ~ '^[0-9]{10,15}$'),
  empresa text,
  cnpj text,
  segmento text,
  tipo_negocio text check (tipo_negocio is null or tipo_negocio in ('comercio', 'servico', 'ambos')),
  uf text check (uf is null or char_length(uf) = 2),
  cidade text,
  fonte text not null default 'manual',
  meio text,
  campanha text,
  observacao text,
  consent_origem text,
  consent_em timestamptz,
  criado_por uuid,
  criado_em timestamptz not null default now()
);

create unique index if not exists leads_email_uidx on public.leads (lower(email)) where email is not null;
create unique index if not exists leads_telefone_uidx on public.leads (telefone) where telefone is not null;

-- Acompanhamento comercial. A chave é 't:<loja>' (cadastro) ou 'p:<lead>' (prospect).
create table if not exists public.lead_crm (
  lead_key text primary key,
  status text check (status is null or status in ('new', 'contacted', 'qualified', 'trial', 'won', 'lost', 'disqualified')),
  owner_id uuid,
  lost_reason text,
  next_followup_at timestamptz,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);

create table if not exists public.lead_notes (
  id uuid primary key default gen_random_uuid(),
  lead_key text not null,
  author_id uuid,
  channel text not null default 'note' check (channel in ('whatsapp', 'call', 'email', 'note')),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  next_followup_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists lead_notes_chave_idx on public.lead_notes (lead_key, created_at desc);

alter table public.lead_events enable row level security;
alter table public.leads enable row level security;
alter table public.lead_crm enable row level security;
alter table public.lead_notes enable row level security;
revoke all on public.lead_events from anon, authenticated;
revoke all on public.leads from anon, authenticated;
revoke all on public.lead_crm from anon, authenticated;
revoke all on public.lead_notes from anon, authenticated;

-- ===========================================================================
-- 2. Visão unificada (cadastros + prospects) - uso interno
-- ===========================================================================
create or replace view public.lead_unificado
with (security_invoker = true) as
select
  u.*,
  (u.assinatura_status = 'active' or u.first_paid_at is not null) as convertido,
  (u.vendas > 0) as ativou,
  case when u.first_paid_at is not null
       then round((extract(epoch from (u.first_paid_at - u.criado_em)) / 86400)::numeric, 1) end as dias_ate_pagar,
  case when u.primeira_venda_em is not null
       then round((extract(epoch from (u.primeira_venda_em - u.criado_em)) / 86400)::numeric, 1) end as dias_ate_ativar,
  extract(dow from (u.criado_em at time zone 'America/Sao_Paulo'))::integer as dia_semana,
  extract(hour from (u.criado_em at time zone 'America/Sao_Paulo'))::integer as hora,
  (select p.preco_mensal from public.plans p where p.id = u.plano) as valor_plano,
  least(100,
    (case when u.telefone is not null then 15 else 0 end)
    + (case when u.tem_cnpj then 10 else 0 end)
    + (case when u.cep is not null then 5 else 0 end)
    + (case when u.produtos >= 5 then 15 else 0 end)
    + (case when u.vendas >= 1 then 25 else 0 end)
    + (case when u.vendas >= 10 then 10 else 0 end)
    + (case when u.plano in ('pro', 'scale') then 10 else 0 end)
    + (case when u.fonte_declarada in ('indicacao', 'evento') then 10 else 0 end)
  )::integer as score,
  c.status as crm_status,
  c.owner_id,
  c.lost_reason,
  c.next_followup_at,
  case
    when (u.assinatura_status = 'active' or u.first_paid_at is not null) and u.assinatura_status <> 'canceled' then 'won'
    when c.status is not null then c.status
    when u.origem_tipo = 'cadastro' and u.assinatura_status = 'trialing' and u.trial_ends_at > now() then 'trial'
    when u.origem_tipo = 'cadastro'
         and (u.assinatura_status = 'canceled' or (u.assinatura_status = 'past_due' and u.first_paid_at is null)) then 'lost'
    else 'new'
  end as status
from (
  select
    't:' || t.id::text as lead_key,
    'cadastro'::text as origem_tipo,
    t.id as tenant_id,
    null::uuid as prospect_id,
    (select 'p:' || l2.id::text from public.leads l2
      where (l2.email is not null and lower(l2.email) = lower(t.email))
         or (l2.telefone is not null and l2.telefone = t.phone)
      limit 1) as prospect_key,
    coalesce(t.owner_name, t.name) as nome,
    t.name as empresa,
    lower(t.email) as email,
    t.phone as telefone,
    nullif(upper(t.state), '') as uf,
    nullif(btrim(t.city), '') as cidade,
    nullif(btrim(t.neighborhood), '') as bairro,
    nullif(regexp_replace(coalesce(t.zip_code, ''), '\D', '', 'g'), '') as cep,
    t.business_segment as segmento,
    t.business_type as tipo_negocio,
    (t.document is not null and btrim(t.document) <> '') as tem_cnpj,
    coalesce(t.referral_source, 'nao_informado') as fonte_declarada,
    t.referral_detail as detalhe_fonte,
    coalesce(nullif(t.signup_source #>> '{first_touch,utm_source}', ''), nullif(t.signup_source ->> 'utm_source', ''), 'direto') as utm_source,
    coalesce(nullif(t.signup_source #>> '{first_touch,utm_medium}', ''), nullif(t.signup_source ->> 'utm_medium', '')) as utm_medium,
    coalesce(nullif(t.signup_source #>> '{first_touch,utm_campaign}', ''), nullif(t.signup_source ->> 'utm_campaign', '')) as utm_campaign,
    nullif(t.signup_source #>> '{last_touch,utm_source}', '') as last_utm_source,
    coalesce(
      nullif(t.signup_source #>> '{first_touch,referrer_host}', ''),
      nullif(split_part(regexp_replace(coalesce(t.signup_source ->> 'referrer', ''), '^https?://', ''), '/', 1), '')
    ) as referrer_host,
    nullif(t.signup_source ->> 'landing_page', '') as landing_page,
    nullif(t.signup_source #>> '{device,tipo}', '') as dispositivo,
    nullif(t.signup_source #>> '{device,so}', '') as sistema,
    nullif(t.signup_source #>> '{device,navegador}', '') as navegador,
    nullif(t.signup_source ->> 'visitor_id', '') as visitor_id,
    t.created_at as criado_em,
    s.plan_id as plano,
    s.status::text as assinatura_status,
    s.trial_ends_at,
    s.first_paid_at,
    s.canceled_at,
    (select min(x.created_at) from public.sales x where x.tenant_id = t.id and x.status::text = 'completed') as primeira_venda_em,
    (select count(*) from public.sales x where x.tenant_id = t.id and x.status::text = 'completed')::bigint as vendas,
    (select count(*) from public.products p where p.tenant_id = t.id)::bigint as produtos,
    (select count(*) from public.customers c2 where c2.tenant_id = t.id)::bigint as clientes,
    (t.inactive_at is not null) as inativa
  from public.tenants t
  join public.subscriptions s on s.tenant_id = t.id

  union all

  select
    'p:' || l.id::text,
    'prospect'::text,
    null::uuid,
    l.id,
    null::text,
    l.nome,
    l.empresa,
    lower(l.email),
    l.telefone,
    nullif(upper(l.uf), ''),
    nullif(btrim(l.cidade), ''),
    null::text,
    null::text,
    l.segmento,
    l.tipo_negocio,
    (l.cnpj is not null and btrim(l.cnpj) <> ''),
    coalesce(l.fonte, 'manual'),
    null::text,
    coalesce(l.fonte, 'manual'),
    l.meio,
    l.campanha,
    null::text,
    null::text,
    null::text,
    null::text,
    null::text,
    null::text,
    null::text,
    l.criado_em,
    null::text,
    'prospect'::text,
    null::timestamptz,
    null::timestamptz,
    null::timestamptz,
    null::timestamptz,
    0::bigint,
    0::bigint,
    0::bigint,
    false
  from public.leads l
  where not exists (
    select 1 from public.tenants t2
    where (l.email is not null and lower(t2.email) = lower(l.email))
       or (l.telefone is not null and t2.phone = l.telefone)
  )
) u
left join public.lead_crm c on c.lead_key = u.lead_key;

revoke all on public.lead_unificado from anon, authenticated;

-- ===========================================================================
-- 3. Consultas do painel (somente administrador da plataforma)
-- ===========================================================================
create or replace function public.admin_leads_base(
  p_ini timestamptz,
  p_fim timestamptz,
  p_uf text default null,
  p_segmento text default null,
  p_fonte text default null,
  p_plano text default null,
  p_tipo text default null
)
returns table (
  lead_key text,
  origem_tipo text,
  uf text,
  cidade text,
  segmento text,
  tipo_negocio text,
  fonte_declarada text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  last_utm_source text,
  referrer_host text,
  landing_page text,
  dispositivo text,
  sistema text,
  navegador text,
  criado_em timestamptz,
  dia_semana integer,
  hora integer,
  plano text,
  assinatura_status text,
  status text,
  lost_reason text,
  score integer,
  vendas bigint,
  produtos bigint,
  clientes bigint,
  tem_telefone boolean,
  tem_email boolean,
  tem_cnpj boolean,
  convertido boolean,
  ativou boolean,
  dias_ate_pagar numeric,
  dias_ate_ativar numeric,
  valor_plano numeric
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
  select b.lead_key, b.origem_tipo, b.uf, b.cidade, b.segmento, b.tipo_negocio, b.fonte_declarada,
         b.utm_source, b.utm_medium, b.utm_campaign, b.last_utm_source, b.referrer_host, b.landing_page,
         b.dispositivo, b.sistema, b.navegador, b.criado_em, b.dia_semana, b.hora, b.plano,
         b.assinatura_status, b.status, b.lost_reason, b.score, b.vendas, b.produtos, b.clientes,
         (b.telefone is not null), (b.email is not null), b.tem_cnpj, b.convertido, b.ativou,
         b.dias_ate_pagar, b.dias_ate_ativar, b.valor_plano
  from public.lead_unificado b
  where b.criado_em >= p_ini
    and b.criado_em < p_fim
    and (p_uf is null or b.uf = upper(p_uf))
    and (p_segmento is null or b.segmento = p_segmento)
    and (p_fonte is null or b.fonte_declarada = p_fonte or b.utm_source = p_fonte)
    and (p_plano is null or b.plano = p_plano)
    and (p_tipo is null or b.origem_tipo = p_tipo)
  order by b.criado_em
  limit 20000;
end;
$$;

create or replace function public.admin_leads_funil_eventos(p_ini timestamptz, p_fim timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  return jsonb_build_object(
    'visitantes', (select count(distinct e.visitor_id) from public.lead_events e
                    where e.event_name = 'page_view' and e.created_at >= p_ini and e.created_at < p_fim),
    'iniciaram', (select count(distinct e.visitor_id) from public.lead_events e
                   where e.event_name = 'form_start' and e.created_at >= p_ini and e.created_at < p_fim),
    'desde', (select min(e.created_at) from public.lead_events e)
  );
end;
$$;

create or replace function public.admin_leads_filtros()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  return jsonb_build_object(
    'ufs', (select coalesce(jsonb_agg(distinct b.uf order by b.uf), '[]'::jsonb) from public.lead_unificado b where b.uf is not null),
    'segmentos', (select coalesce(jsonb_agg(distinct b.segmento order by b.segmento), '[]'::jsonb) from public.lead_unificado b where b.segmento is not null),
    'fontes', (select coalesce(jsonb_agg(distinct b.fonte_declarada order by b.fonte_declarada), '[]'::jsonb) from public.lead_unificado b),
    'admins', (select coalesce(jsonb_agg(jsonb_build_object('id', pa.user_id, 'email', u.email)), '[]'::jsonb)
               from public.platform_admins pa join auth.users u on u.id = pa.user_id)
  );
end;
$$;

create or replace function public.admin_leads_lista(
  p_ini timestamptz,
  p_fim timestamptz,
  p_uf text default null,
  p_segmento text default null,
  p_fonte text default null,
  p_plano text default null,
  p_tipo text default null,
  p_status text default null,
  p_score_min integer default null,
  p_busca text default null,
  p_so_telefone boolean default false,
  p_so_cnpj boolean default false,
  p_ordem text default 'recentes',
  p_limite integer default 25,
  p_deslocamento integer default 0
)
returns table (
  lead_key text,
  origem_tipo text,
  tenant_id uuid,
  nome text,
  empresa text,
  email text,
  telefone text,
  uf text,
  cidade text,
  segmento text,
  fonte_declarada text,
  utm_source text,
  utm_campaign text,
  criado_em timestamptz,
  plano text,
  assinatura_status text,
  status text,
  score integer,
  vendas bigint,
  produtos bigint,
  owner_email text,
  next_followup_at timestamptz,
  lost_reason text,
  trial_ends_at timestamptz,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_busca text := nullif(btrim(coalesce(p_busca, '')), '');
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  return query
  select b.lead_key, b.origem_tipo, b.tenant_id, b.nome, b.empresa, b.email, b.telefone, b.uf, b.cidade,
         b.segmento, b.fonte_declarada, b.utm_source, b.utm_campaign, b.criado_em, b.plano,
         b.assinatura_status, b.status, b.score, b.vendas, b.produtos,
         (select u.email::text from auth.users u where u.id = b.owner_id),
         b.next_followup_at, b.lost_reason, b.trial_ends_at,
         count(*) over ()
  from public.lead_unificado b
  where b.criado_em >= p_ini
    and b.criado_em < p_fim
    and (p_uf is null or b.uf = upper(p_uf))
    and (p_segmento is null or b.segmento = p_segmento)
    and (p_fonte is null or b.fonte_declarada = p_fonte or b.utm_source = p_fonte)
    and (p_plano is null or b.plano = p_plano)
    and (p_tipo is null or b.origem_tipo = p_tipo)
    and (p_status is null or b.status = p_status)
    and (p_score_min is null or b.score >= p_score_min)
    and (not coalesce(p_so_telefone, false) or b.telefone is not null)
    and (not coalesce(p_so_cnpj, false) or b.tem_cnpj)
    and (v_busca is null
         or b.nome ilike '%' || v_busca || '%'
         or b.empresa ilike '%' || v_busca || '%'
         or b.email ilike '%' || v_busca || '%'
         or (regexp_replace(v_busca, '\D', '', 'g') <> ''
             and b.telefone ilike '%' || regexp_replace(v_busca, '\D', '', 'g') || '%'))
  order by
    (case when p_ordem = 'score' then b.score end) desc nulls last,
    (case when p_ordem = 'followup' then b.next_followup_at end) asc nulls last,
    (case when p_ordem = 'nome' then lower(b.nome) end) asc nulls last,
    b.criado_em desc
  limit least(greatest(coalesce(p_limite, 25), 1), 5000)
  offset greatest(coalesce(p_deslocamento, 0), 0);
end;
$$;

create or replace function public.admin_lead_detalhe(p_lead_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  b public.lead_unificado;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  select * into b from public.lead_unificado v where v.lead_key = p_lead_key;

  if not found then
    raise exception 'Lead não encontrado';
  end if;

  return jsonb_build_object(
    'lead', to_jsonb(b) || jsonb_build_object(
      'owner_email', (select u.email::text from auth.users u where u.id = b.owner_id)
    ),
    'notas', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', n.id, 'canal', n.channel, 'texto', n.body, 'followup', n.next_followup_at,
        'criada_em', n.created_at, 'autor', (select u.email::text from auth.users u where u.id = n.author_id)
      ) order by n.created_at desc), '[]'::jsonb)
      from public.lead_notes n
      where n.lead_key = p_lead_key or (b.prospect_key is not null and n.lead_key = b.prospect_key)
    ),
    'eventos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'quando', e.created_at, 'evento', e.event_name, 'pagina', e.page_path,
        'origem', e.utm ->> 'utm_source', 'referrer', e.referrer_host, 'dispositivo', e.device ->> 'tipo'
      ) order by e.created_at), '[]'::jsonb)
      from (
        select * from public.lead_events ev
        where (b.tenant_id is not null and ev.tenant_id = b.tenant_id)
           or (b.visitor_id is not null and ev.visitor_id = b.visitor_id)
        order by ev.created_at desc
        limit 100
      ) e
    ),
    'faturas', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'tipo', i.kind, 'estado', i.status, 'valor', i.amount, 'vencimento', i.due_date, 'pago_em', i.paid_at
      ) order by i.due_date desc), '[]'::jsonb)
      from (
        select * from public.billing_invoices bi where bi.tenant_id = b.tenant_id order by bi.due_date desc limit 10
      ) i
    )
  );
end;
$$;

-- ===========================================================================
-- 4. Acompanhamento comercial e prospects
-- ===========================================================================
create or replace function public.admin_lead_crm_salvar(
  p_lead_key text,
  p_status text,
  p_owner_id uuid,
  p_lost_reason text,
  p_next_followup_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  if p_status is not null and p_status not in ('new', 'contacted', 'qualified', 'trial', 'won', 'lost', 'disqualified') then
    raise exception 'Status inválido';
  end if;

  if p_status in ('lost', 'disqualified') and coalesce(btrim(p_lost_reason), '') = '' then
    raise exception 'Informe o motivo da perda';
  end if;

  if not exists (select 1 from public.lead_unificado v where v.lead_key = p_lead_key) then
    raise exception 'Lead não encontrado';
  end if;

  if p_owner_id is not null and not exists (select 1 from public.platform_admins where user_id = p_owner_id) then
    raise exception 'Responsável inválido';
  end if;

  insert into public.lead_crm (lead_key, status, owner_id, lost_reason, next_followup_at, atualizado_por)
  values (p_lead_key, p_status, p_owner_id, nullif(btrim(coalesce(p_lost_reason, '')), ''), p_next_followup_at, auth.uid())
  on conflict (lead_key) do update
    set status = excluded.status,
        owner_id = excluded.owner_id,
        lost_reason = excluded.lost_reason,
        next_followup_at = excluded.next_followup_at,
        atualizado_em = now(),
        atualizado_por = excluded.atualizado_por;
end;
$$;

create or replace function public.admin_lead_nota_criar(
  p_lead_key text,
  p_canal text,
  p_texto text,
  p_followup timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  if not exists (select 1 from public.lead_unificado v where v.lead_key = p_lead_key) then
    raise exception 'Lead não encontrado';
  end if;

  if char_length(btrim(coalesce(p_texto, ''))) < 1 then
    raise exception 'Escreva a anotação';
  end if;

  insert into public.lead_notes (lead_key, author_id, channel, body, next_followup_at)
  values (p_lead_key, auth.uid(), coalesce(p_canal, 'note'), btrim(p_texto), p_followup);

  if p_followup is not null then
    insert into public.lead_crm (lead_key, next_followup_at, atualizado_por)
    values (p_lead_key, p_followup, auth.uid())
    on conflict (lead_key) do update
      set next_followup_at = excluded.next_followup_at, atualizado_em = now(), atualizado_por = excluded.atualizado_por;
  end if;
end;
$$;

create or replace function public.admin_leads_lote(
  p_lead_keys text[],
  p_status text,
  p_owner_id uuid,
  p_lost_reason text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  if coalesce(array_length(p_lead_keys, 1), 0) = 0 or array_length(p_lead_keys, 1) > 200 then
    raise exception 'Selecione de 1 a 200 leads';
  end if;

  if p_status is null and p_owner_id is null then
    raise exception 'Escolha um status ou um responsável';
  end if;

  if p_status is not null and p_status not in ('new', 'contacted', 'qualified', 'trial', 'won', 'lost', 'disqualified') then
    raise exception 'Status inválido';
  end if;

  if p_status in ('lost', 'disqualified') and coalesce(btrim(p_lost_reason), '') = '' then
    raise exception 'Informe o motivo da perda';
  end if;

  if p_owner_id is not null and not exists (select 1 from public.platform_admins where user_id = p_owner_id) then
    raise exception 'Responsável inválido';
  end if;

  insert into public.lead_crm (lead_key, status, owner_id, lost_reason, atualizado_por)
  select k, p_status, p_owner_id, nullif(btrim(coalesce(p_lost_reason, '')), ''), auth.uid()
  from unnest(p_lead_keys) k
  where exists (select 1 from public.lead_unificado v where v.lead_key = k)
  on conflict (lead_key) do update
    set status = coalesce(excluded.status, public.lead_crm.status),
        owner_id = coalesce(excluded.owner_id, public.lead_crm.owner_id),
        lost_reason = coalesce(excluded.lost_reason, public.lead_crm.lost_reason),
        atualizado_em = now(),
        atualizado_por = excluded.atualizado_por;

  get diagnostics v_total = row_count;

  return v_total;
end;
$$;

-- Núcleo de criação de prospects (usado pelo painel e pelo webhook de formulários).
create or replace function public.prospect_inserir(
  p_nome text,
  p_email text,
  p_telefone text,
  p_empresa text,
  p_cnpj text,
  p_segmento text,
  p_tipo_negocio text,
  p_uf text,
  p_cidade text,
  p_fonte text,
  p_meio text,
  p_campanha text,
  p_observacao text,
  p_consent_origem text,
  p_criado_por uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_tel text := nullif(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'), '');
begin
  if v_email is null and v_tel is null then
    raise exception 'Informe e-mail ou telefone';
  end if;

  if exists (
    select 1 from public.tenants t
    where (v_email is not null and lower(t.email) = v_email) or (v_tel is not null and t.phone = v_tel)
  ) then
    raise exception 'Esta pessoa já tem cadastro no sistema';
  end if;

  insert into public.leads (
    nome, email, telefone, empresa, cnpj, segmento, tipo_negocio, uf, cidade,
    fonte, meio, campanha, observacao, consent_origem, consent_em, criado_por
  )
  values (
    btrim(p_nome), v_email, v_tel, nullif(btrim(coalesce(p_empresa, '')), ''),
    nullif(btrim(coalesce(p_cnpj, '')), ''), nullif(btrim(coalesce(p_segmento, '')), ''),
    nullif(btrim(coalesce(p_tipo_negocio, '')), ''), nullif(upper(btrim(coalesce(p_uf, ''))), ''),
    nullif(btrim(coalesce(p_cidade, '')), ''), coalesce(nullif(btrim(coalesce(p_fonte, '')), ''), 'manual'),
    nullif(btrim(coalesce(p_meio, '')), ''), nullif(btrim(coalesce(p_campanha, '')), ''),
    nullif(btrim(coalesce(p_observacao, '')), ''),
    nullif(btrim(coalesce(p_consent_origem, '')), ''),
    case when nullif(btrim(coalesce(p_consent_origem, '')), '') is null then null else now() end,
    p_criado_por
  )
  returning id into v_id;

  return 'p:' || v_id::text;
exception
  when unique_violation then
    raise exception 'Já existe um lead com este e-mail ou telefone';
end;
$$;

revoke execute on function public.prospect_inserir(text, text, text, text, text, text, text, text, text, text, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.prospect_inserir(text, text, text, text, text, text, text, text, text, text, text, text, text, text, uuid) to service_role;

create or replace function public.admin_prospect_criar(
  p_nome text,
  p_email text,
  p_telefone text,
  p_empresa text,
  p_cnpj text,
  p_segmento text,
  p_tipo_negocio text,
  p_uf text,
  p_cidade text,
  p_fonte text,
  p_meio text,
  p_campanha text,
  p_observacao text,
  p_consent_origem text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  v_key := public.prospect_inserir(
    p_nome, p_email, p_telefone, p_empresa, p_cnpj, p_segmento, p_tipo_negocio, p_uf, p_cidade,
    p_fonte, p_meio, p_campanha, p_observacao, p_consent_origem, auth.uid()
  );

  perform public.admin_registrar('criar_lead', null, jsonb_build_object('lead', v_key, 'fonte', p_fonte));

  return v_key;
end;
$$;

-- Exclusão a pedido do titular (LGPD): apaga o prospect e todo o acompanhamento dele.
create or replace function public.admin_prospect_excluir(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  delete from public.lead_notes where lead_key = 'p:' || p_id::text;
  delete from public.lead_crm where lead_key = 'p:' || p_id::text;
  delete from public.leads where id = p_id;

  perform public.admin_registrar('excluir_lead', null, jsonb_build_object('lead', 'p:' || p_id::text));
end;
$$;

-- Retenção: eventos de navegação ficam por 13 meses (chamada pelo cron diário).
create or replace function public.leads_limpar_eventos()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  delete from public.lead_events where created_at < now() - interval '13 months';

  get diagnostics v_total = row_count;

  return v_total;
end;
$$;

revoke execute on function public.leads_limpar_eventos() from public, anon, authenticated;
grant execute on function public.leads_limpar_eventos() to service_role;

revoke execute on function public.admin_leads_base(timestamptz, timestamptz, text, text, text, text, text) from public, anon;
revoke execute on function public.admin_leads_funil_eventos(timestamptz, timestamptz) from public, anon;
revoke execute on function public.admin_leads_filtros() from public, anon;
revoke execute on function public.admin_leads_lista(timestamptz, timestamptz, text, text, text, text, text, text, integer, text, boolean, boolean, text, integer, integer) from public, anon;
revoke execute on function public.admin_lead_detalhe(text) from public, anon;
revoke execute on function public.admin_lead_crm_salvar(text, text, uuid, text, timestamptz) from public, anon;
revoke execute on function public.admin_lead_nota_criar(text, text, text, timestamptz) from public, anon;
revoke execute on function public.admin_leads_lote(text[], text, uuid, text) from public, anon;
revoke execute on function public.admin_prospect_criar(text, text, text, text, text, text, text, text, text, text, text, text, text, text) from public, anon;
revoke execute on function public.admin_prospect_excluir(uuid) from public, anon;

grant execute on function public.admin_leads_base(timestamptz, timestamptz, text, text, text, text, text) to authenticated;
grant execute on function public.admin_leads_funil_eventos(timestamptz, timestamptz) to authenticated;
grant execute on function public.admin_leads_filtros() to authenticated;
grant execute on function public.admin_leads_lista(timestamptz, timestamptz, text, text, text, text, text, text, integer, text, boolean, boolean, text, integer, integer) to authenticated;
grant execute on function public.admin_lead_detalhe(text) to authenticated;
grant execute on function public.admin_lead_crm_salvar(text, text, uuid, text, timestamptz) to authenticated;
grant execute on function public.admin_lead_nota_criar(text, text, text, timestamptz) to authenticated;
grant execute on function public.admin_leads_lote(text[], text, uuid, text) to authenticated;
grant execute on function public.admin_prospect_criar(text, text, text, text, text, text, text, text, text, text, text, text, text, text) to authenticated;
grant execute on function public.admin_prospect_excluir(uuid) to authenticated;
