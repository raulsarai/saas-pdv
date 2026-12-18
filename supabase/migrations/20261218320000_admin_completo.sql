-- Administração completa: modo suporte (leitura), auditoria, erros de cobrança, avisos,
-- flags por loja, planos editáveis e métricas de SaaS.

-- ===========================================================================
-- 1. Modo suporte: entrar como cliente, somente leitura
-- ===========================================================================
create table if not exists public.support_sessions (
  id uuid primary key default gen_random_uuid(),
  staff_user_id uuid not null,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) >= 10),
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  ended_at timestamptz
);

create index if not exists support_sessions_ativas_idx
  on public.support_sessions (staff_user_id) where ended_at is null;

alter table public.support_sessions enable row level security;
revoke all on public.support_sessions from anon, authenticated;

-- As políticas de leitura do sistema usam user_tenant_ids(). Incluir a loja da sessão de suporte
-- libera a LEITURA. As políticas de escrita usam is_tenant_admin() e continuam exigindo ser membro.
create or replace function public.user_tenant_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select tm.tenant_id from public.tenant_members tm where tm.user_id = auth.uid()
  union
  select ss.tenant_id from public.support_sessions ss
  where ss.staff_user_id = auth.uid() and ss.ended_at is null and ss.ends_at > now();
$$;

-- Loja inativa não grava dados pelo banco (a API já bloqueia tudo com mensagem amigável).
create or replace function public.is_tenant_admin(target_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenant_members tm
    join public.tenants t on t.id = tm.tenant_id
    where tm.tenant_id = target_tenant_id
      and tm.user_id = auth.uid()
      and tm.role in ('owner', 'manager')
      and t.inactive_at is null
  );
$$;

create or replace function public.suporte_sessao_ativa()
returns table (tenant_id uuid, ends_at timestamptz, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select ss.tenant_id, ss.ends_at, ss.reason
  from public.support_sessions ss
  where ss.staff_user_id = auth.uid() and ss.ended_at is null and ss.ends_at > now()
  order by ss.started_at desc
  limit 1;
$$;

create or replace function public.admin_suporte_iniciar(p_tenant_id uuid, p_motivo text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fim timestamptz := now() + interval '30 minutes';
begin
  if not public.is_platform_staff() then
    raise exception 'Acesso negado';
  end if;

  if char_length(btrim(coalesce(p_motivo, ''))) < 10 then
    raise exception 'Descreva o motivo do acesso (mínimo de 10 caracteres)';
  end if;

  if not exists (select 1 from public.tenants where id = p_tenant_id) then
    raise exception 'Loja não encontrada';
  end if;

  update public.support_sessions
  set ended_at = now()
  where staff_user_id = auth.uid() and ended_at is null;

  insert into public.support_sessions (staff_user_id, tenant_id, reason, ends_at)
  values (auth.uid(), p_tenant_id, btrim(p_motivo), v_fim);

  perform public.admin_registrar(
    'suporte_iniciar', p_tenant_id, jsonb_build_object('motivo', btrim(p_motivo), 'ate', v_fim)
  );

  return v_fim;
end;
$$;

create or replace function public.admin_suporte_encerrar()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
begin
  if not public.is_platform_staff() then
    raise exception 'Acesso negado';
  end if;

  update public.support_sessions
  set ended_at = now()
  where staff_user_id = auth.uid() and ended_at is null
  returning tenant_id into v_tenant;

  if v_tenant is not null then
    perform public.admin_registrar('suporte_encerrar', v_tenant, '{}'::jsonb);
  end if;
end;
$$;

-- A tela de assinatura também precisa abrir no modo suporte.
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
  if not (p_tenant_id in (select public.user_tenant_ids())) then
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

revoke execute on function public.suporte_sessao_ativa() from public, anon;
revoke execute on function public.admin_suporte_iniciar(uuid, text) from public, anon;
revoke execute on function public.admin_suporte_encerrar() from public, anon;
grant execute on function public.suporte_sessao_ativa() to authenticated;
grant execute on function public.admin_suporte_iniciar(uuid, text) to authenticated;
grant execute on function public.admin_suporte_encerrar() to authenticated;

-- ===========================================================================
-- 2. Auditoria
-- ===========================================================================
create or replace function public.admin_registrar_acesso()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_staff() then
    return;
  end if;

  if exists (
    select 1 from public.admin_audit
    where admin_user_id = auth.uid() and action = 'acesso_painel'
      and created_at > now() - interval '30 minutes'
  ) then
    return;
  end if;

  perform public.admin_registrar('acesso_painel', null, jsonb_build_object('papel', public.platform_papel()));
end;
$$;

create or replace function public.admin_auditoria(
  p_origem text default 'plataforma',
  p_tenant_id uuid default null,
  p_acao text default null,
  p_limite integer default 200
)
returns table (
  quando timestamptz,
  origem text,
  acao text,
  tenant_id uuid,
  loja text,
  usuario text,
  detalhes jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limite integer := least(greatest(coalesce(p_limite, 200), 1), 500);
begin
  if not public.is_platform_staff() then
    raise exception 'Acesso negado';
  end if;

  if p_origem = 'lojas' then
    return query
    select a.created_at, 'lojas'::text, a.action, a.tenant_id, t.name,
           (select u.email::text from auth.users u where u.id = a.user_id), a.payload
    from public.audit_logs a
    left join public.tenants t on t.id = a.tenant_id
    where (p_tenant_id is null or a.tenant_id = p_tenant_id)
      and (p_acao is null or a.action ilike '%' || p_acao || '%')
    order by a.created_at desc
    limit v_limite;
  else
    return query
    select a.created_at, 'plataforma'::text, a.action, a.tenant_id, t.name,
           (select u.email::text from auth.users u where u.id = a.admin_user_id), a.details
    from public.admin_audit a
    left join public.tenants t on t.id = a.tenant_id
    where (p_tenant_id is null or a.tenant_id = p_tenant_id)
      and (p_acao is null or a.action ilike '%' || p_acao || '%')
    order by a.created_at desc
    limit v_limite;
  end if;
end;
$$;

revoke execute on function public.admin_registrar_acesso() from public, anon;
revoke execute on function public.admin_auditoria(text, uuid, text, integer) from public, anon;
grant execute on function public.admin_registrar_acesso() to authenticated;
grant execute on function public.admin_auditoria(text, uuid, text, integer) to authenticated;

-- ===========================================================================
-- 3. Erros de integração (eventos do Asaas)
-- ===========================================================================
alter table public.billing_events
  add column if not exists erro text,
  add column if not exists erro_em timestamptz,
  add column if not exists tentativas integer not null default 0;

-- Um evento que falhou no meio do caminho precisa ser processado de novo quando o Asaas reenviar.
create or replace function public.registrar_evento_billing(p_id text, p_event text, p_payload jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.billing_events (id, event, payload)
  values (p_id, p_event, p_payload)
  on conflict (id) do nothing;

  if found then
    return true;
  end if;

  return exists (
    select 1 from public.billing_events where id = p_id and processado_em is null
  );
end;
$$;

create or replace function public.admin_eventos_billing(
  p_somente_problemas boolean default true,
  p_limite integer default 100
)
returns table (
  id text,
  evento text,
  pagamento text,
  valor numeric,
  recebido_em timestamptz,
  processado_em timestamptz,
  erro text,
  erro_em timestamptz,
  tentativas integer,
  estado text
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
  select e.id, e.event, e.payload -> 'payment' ->> 'id',
         case when (e.payload -> 'payment' ->> 'value') ~ '^[0-9.]+$'
              then (e.payload -> 'payment' ->> 'value')::numeric else null end,
         e.recebido_em, e.processado_em, e.erro, e.erro_em, e.tentativas,
         case when e.processado_em is null then 'pendente'
              when e.erro is not null then 'ignorado'
              else 'ok' end
  from public.billing_events e
  where not coalesce(p_somente_problemas, true)
     or e.processado_em is null
     or e.erro is not null
  order by e.recebido_em desc
  limit least(greatest(coalesce(p_limite, 100), 1), 300);
end;
$$;

create or replace function public.admin_eventos_resumo()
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
    'recebidos_24h', (select count(*) from public.billing_events where recebido_em > now() - interval '24 hours'),
    'pendentes', (select count(*) from public.billing_events where processado_em is null),
    'ignorados', (select count(*) from public.billing_events where processado_em is not null and erro is not null),
    'ultimo_recebido', (select max(recebido_em) from public.billing_events)
  );
end;
$$;

revoke execute on function public.admin_eventos_billing(boolean, integer) from public, anon;
revoke execute on function public.admin_eventos_resumo() from public, anon;
grant execute on function public.admin_eventos_billing(boolean, integer) to authenticated;
grant execute on function public.admin_eventos_resumo() to authenticated;

-- ===========================================================================
-- 4. Avisos e banners dentro do sistema
-- ===========================================================================
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(btrim(titulo)) between 2 and 120),
  mensagem text not null check (char_length(btrim(mensagem)) between 2 and 600),
  tipo text not null default 'info' check (tipo in ('info', 'aviso', 'manutencao', 'novidade')),
  alvo_plano text,
  tenant_id uuid references public.tenants(id) on delete cascade,
  link text,
  inicio timestamptz not null default now(),
  fim timestamptz,
  ativo boolean not null default true,
  criado_por uuid,
  criado_em timestamptz not null default now()
);

alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;

create or replace function public.avisos_da_loja(p_tenant_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plano text;
begin
  if not (p_tenant_id in (select public.user_tenant_ids())) then
    raise exception 'Acesso negado ao tenant informado';
  end if;

  v_plano := public.plano_efetivo_interno(p_tenant_id);

  return (
    select coalesce(jsonb_agg(
      jsonb_build_object('id', a.id, 'titulo', a.titulo, 'mensagem', a.mensagem, 'tipo', a.tipo, 'link', a.link)
      order by a.criado_em desc
    ), '[]'::jsonb)
    from (
      select * from public.announcements x
      where x.ativo
        and x.inicio <= now()
        and (x.fim is null or x.fim > now())
        and (x.alvo_plano is null or x.alvo_plano = v_plano)
        and (x.tenant_id is null or x.tenant_id = p_tenant_id)
      order by x.criado_em desc
      limit 5
    ) a
  );
end;
$$;

create or replace function public.admin_avisos()
returns table (
  id uuid,
  titulo text,
  mensagem text,
  tipo text,
  alvo_plano text,
  loja text,
  link text,
  inicio timestamptz,
  fim timestamptz,
  ativo boolean,
  vigente boolean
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
  select a.id, a.titulo, a.mensagem, a.tipo, a.alvo_plano, t.name, a.link, a.inicio, a.fim, a.ativo,
         (a.ativo and a.inicio <= now() and (a.fim is null or a.fim > now()))
  from public.announcements a
  left join public.tenants t on t.id = a.tenant_id
  order by a.criado_em desc;
end;
$$;

create or replace function public.admin_aviso_criar(
  p_titulo text,
  p_mensagem text,
  p_tipo text,
  p_alvo_plano text,
  p_slug text,
  p_link text,
  p_inicio timestamptz,
  p_fim timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
  v_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  if nullif(btrim(coalesce(p_slug, '')), '') is not null then
    select id into v_tenant from public.tenants where slug = lower(btrim(p_slug));

    if v_tenant is null then
      raise exception 'Loja não encontrada para o endereço informado';
    end if;
  end if;

  if nullif(btrim(coalesce(p_alvo_plano, '')), '') is not null
     and not exists (select 1 from public.plans where id = p_alvo_plano) then
    raise exception 'Plano inválido';
  end if;

  insert into public.announcements (titulo, mensagem, tipo, alvo_plano, tenant_id, link, inicio, fim, criado_por)
  values (
    btrim(p_titulo), btrim(p_mensagem), p_tipo,
    nullif(btrim(coalesce(p_alvo_plano, '')), ''), v_tenant,
    nullif(btrim(coalesce(p_link, '')), ''),
    coalesce(p_inicio, now()), p_fim, auth.uid()
  )
  returning id into v_id;

  perform public.admin_registrar('criar_aviso', v_tenant, jsonb_build_object('titulo', btrim(p_titulo), 'tipo', p_tipo));

  return v_id;
end;
$$;

create or replace function public.admin_aviso_alternar(p_id uuid, p_ativo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  update public.announcements set ativo = p_ativo where id = p_id;

  if not found then
    raise exception 'Aviso não encontrado';
  end if;
end;
$$;

create or replace function public.admin_aviso_excluir(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  delete from public.announcements where id = p_id;
end;
$$;

revoke execute on function public.avisos_da_loja(uuid) from public, anon;
revoke execute on function public.admin_avisos() from public, anon;
revoke execute on function public.admin_aviso_criar(text, text, text, text, text, text, timestamptz, timestamptz) from public, anon;
revoke execute on function public.admin_aviso_alternar(uuid, boolean) from public, anon;
revoke execute on function public.admin_aviso_excluir(uuid) from public, anon;
grant execute on function public.avisos_da_loja(uuid) to authenticated;
grant execute on function public.admin_avisos() to authenticated;
grant execute on function public.admin_aviso_criar(text, text, text, text, text, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.admin_aviso_alternar(uuid, boolean) to authenticated;
grant execute on function public.admin_aviso_excluir(uuid) to authenticated;

-- ===========================================================================
-- 5. Flags por loja (liberar recursos em beta para lojas escolhidas)
-- ===========================================================================
create table if not exists public.feature_flags (
  chave text primary key check (chave ~ '^[a-z][a-z0-9_.-]{2,40}$'),
  nome text not null check (char_length(btrim(nome)) between 2 and 80),
  descricao text,
  criada_em timestamptz not null default now()
);

create table if not exists public.tenant_flags (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  chave text not null references public.feature_flags(chave) on delete cascade,
  ativa boolean not null default true,
  definida_por uuid,
  definida_em timestamptz not null default now(),
  primary key (tenant_id, chave)
);

alter table public.feature_flags enable row level security;
alter table public.tenant_flags enable row level security;
revoke all on public.feature_flags from anon, authenticated;
revoke all on public.tenant_flags from anon, authenticated;

create or replace function public.flags_da_loja(p_tenant_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (p_tenant_id in (select public.user_tenant_ids())) then
    raise exception 'Acesso negado ao tenant informado';
  end if;

  return (
    select coalesce(jsonb_agg(f.chave order by f.chave), '[]'::jsonb)
    from public.tenant_flags f
    where f.tenant_id = p_tenant_id and f.ativa
  );
end;
$$;

create or replace function public.flag_ativa(p_tenant_id uuid, p_chave text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tenant_flags f
    where f.tenant_id = p_tenant_id and f.chave = p_chave and f.ativa
  );
$$;

create or replace function public.admin_flags()
returns table (chave text, nome text, descricao text, lojas_ativas bigint, criada_em timestamptz)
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
  select f.chave, f.nome, f.descricao,
         (select count(*) from public.tenant_flags tf where tf.chave = f.chave and tf.ativa),
         f.criada_em
  from public.feature_flags f
  order by f.chave;
end;
$$;

create or replace function public.admin_flag_criar(p_chave text, p_nome text, p_descricao text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  insert into public.feature_flags (chave, nome, descricao)
  values (lower(btrim(p_chave)), btrim(p_nome), nullif(btrim(coalesce(p_descricao, '')), ''));

  perform public.admin_registrar('criar_flag', null, jsonb_build_object('chave', lower(btrim(p_chave))));
exception
  when unique_violation then
    raise exception 'Já existe uma flag com essa chave';
  when check_violation then
    raise exception 'Chave inválida: use minúsculas, números, ponto, hífen ou sublinhado (3 a 41 caracteres)';
end;
$$;

create or replace function public.admin_flag_excluir(p_chave text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  delete from public.feature_flags where chave = p_chave;

  perform public.admin_registrar('excluir_flag', null, jsonb_build_object('chave', p_chave));
end;
$$;

create or replace function public.admin_flag_loja(p_tenant_id uuid, p_chave text, p_ativa boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  if not exists (select 1 from public.feature_flags where chave = p_chave) then
    raise exception 'Flag não encontrada';
  end if;

  insert into public.tenant_flags (tenant_id, chave, ativa, definida_por)
  values (p_tenant_id, p_chave, p_ativa, auth.uid())
  on conflict (tenant_id, chave) do update
    set ativa = excluded.ativa, definida_por = excluded.definida_por, definida_em = now();

  perform public.admin_registrar('flag_loja', p_tenant_id, jsonb_build_object('chave', p_chave, 'ativa', p_ativa));
end;
$$;

create or replace function public.admin_flags_loja(p_tenant_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_staff() then
    raise exception 'Acesso negado';
  end if;

  return (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'chave', f.chave, 'nome', f.nome, 'descricao', f.descricao,
        'ativa', coalesce(tf.ativa, false)
      ) order by f.chave
    ), '[]'::jsonb)
    from public.feature_flags f
    left join public.tenant_flags tf on tf.chave = f.chave and tf.tenant_id = p_tenant_id
  );
end;
$$;

revoke execute on function public.flags_da_loja(uuid) from public, anon;
revoke execute on function public.flag_ativa(uuid, text) from public, anon, authenticated;
revoke execute on function public.admin_flags() from public, anon;
revoke execute on function public.admin_flag_criar(text, text, text) from public, anon;
revoke execute on function public.admin_flag_excluir(text) from public, anon;
revoke execute on function public.admin_flag_loja(uuid, text, boolean) from public, anon;
revoke execute on function public.admin_flags_loja(uuid) from public, anon;
grant execute on function public.flags_da_loja(uuid) to authenticated;
grant execute on function public.flag_ativa(uuid, text) to service_role;
grant execute on function public.admin_flags() to authenticated;
grant execute on function public.admin_flag_criar(text, text, text) to authenticated;
grant execute on function public.admin_flag_excluir(text) to authenticated;
grant execute on function public.admin_flag_loja(uuid, text, boolean) to authenticated;
grant execute on function public.admin_flags_loja(uuid) to authenticated;

-- ===========================================================================
-- 6. Planos editáveis (nome e preços; limites continuam definidos no código)
-- ===========================================================================
create or replace function public.admin_planos()
returns table (
  id text,
  nome text,
  preco_mensal numeric,
  preco_anual_mensal numeric,
  limite_operadores integer,
  ativo boolean,
  ordem integer,
  limite_produtos integer,
  limite_fotos integer,
  assinantes bigint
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
  select p.id, p.nome, p.preco_mensal, p.preco_anual_mensal, p.limite_operadores, p.ativo, p.ordem,
         l.produtos, l.fotos,
         (select count(*) from public.subscriptions s where s.plan_id = p.id and s.status = 'active')
  from public.plans p
  left join public.plano_limites l on l.plano = p.id
  order by p.ordem, p.preco_mensal;
end;
$$;

create or replace function public.admin_plano_salvar(
  p_id text,
  p_nome text,
  p_preco_mensal numeric,
  p_preco_anual_mensal numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes public.plans;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  select * into v_antes from public.plans where id = p_id;

  if not found then
    raise exception 'Plano não encontrado';
  end if;

  if char_length(btrim(coalesce(p_nome, ''))) < 2 or char_length(btrim(p_nome)) > 40 then
    raise exception 'Nome do plano inválido';
  end if;

  if p_preco_mensal is null or p_preco_mensal < 5 or p_preco_mensal > 5000 then
    raise exception 'O preço mensal deve ficar entre R$ 5,00 e R$ 5.000,00';
  end if;

  if p_preco_anual_mensal is null or p_preco_anual_mensal < 5 or p_preco_anual_mensal > p_preco_mensal then
    raise exception 'O preço mensal do plano anual deve ser de R$ 5,00 até o preço mensal';
  end if;

  update public.plans
  set nome = btrim(p_nome),
      preco_mensal = round(p_preco_mensal, 2),
      preco_anual_mensal = round(p_preco_anual_mensal, 2)
  where id = p_id;

  perform public.admin_registrar(
    'editar_plano', null,
    jsonb_build_object(
      'plano', p_id,
      'de', jsonb_build_object('nome', v_antes.nome, 'mensal', v_antes.preco_mensal, 'anual_mensal', v_antes.preco_anual_mensal),
      'para', jsonb_build_object('nome', btrim(p_nome), 'mensal', p_preco_mensal, 'anual_mensal', p_preco_anual_mensal)
    )
  );
end;
$$;

revoke execute on function public.admin_planos() from public, anon;
revoke execute on function public.admin_plano_salvar(text, text, numeric, numeric) from public, anon;
grant execute on function public.admin_planos() to authenticated;
grant execute on function public.admin_plano_salvar(text, text, numeric, numeric) to authenticated;

-- ===========================================================================
-- 7. Métricas de SaaS e saúde do sistema
-- ===========================================================================
create table if not exists public.marketing_spend (
  mes date primary key check (mes = date_trunc('month', mes)::date),
  valor numeric(12, 2) not null check (valor >= 0),
  nota text,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.mrr_snapshots (
  dia date primary key,
  mrr numeric(12, 2) not null,
  ativas integer not null,
  em_trial integer not null,
  inadimplentes integer not null,
  canceladas integer not null
);

alter table public.marketing_spend enable row level security;
alter table public.mrr_snapshots enable row level security;
revoke all on public.marketing_spend from anon, authenticated;
revoke all on public.mrr_snapshots from anon, authenticated;

create or replace function public.mrr_atual()
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(
    case when s.status = 'active'
         then round(
           coalesce(s.list_monthly_amount - s.commitment_discount_monthly,
                    case when s.cycle = 'YEARLY' then p.preco_anual_mensal else p.preco_mensal end)
           * (1 - (case when coalesce(s.desconto_pct, 0) > 0 and (s.desconto_ate is null or s.desconto_ate > now())
                        then s.desconto_pct else 0 end) / 100),
           2)
         else 0 end), 0)
  from public.subscriptions s
  join public.plans p on p.id = s.plan_id;
$$;

revoke execute on function public.mrr_atual() from public, anon, authenticated;
grant execute on function public.mrr_atual() to service_role;

-- Foto diária do MRR (chamada pelo cron).
create or replace function public.billing_snapshot_metricas()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.mrr_snapshots (dia, mrr, ativas, em_trial, inadimplentes, canceladas)
  values (
    (now() at time zone 'America/Sao_Paulo')::date,
    public.mrr_atual(),
    (select count(*) from public.subscriptions where status = 'active'),
    (select count(*) from public.subscriptions where status = 'trialing'),
    (select count(*) from public.subscriptions where status = 'past_due'),
    (select count(*) from public.subscriptions where status = 'canceled')
  )
  on conflict (dia) do update
    set mrr = excluded.mrr, ativas = excluded.ativas, em_trial = excluded.em_trial,
        inadimplentes = excluded.inadimplentes, canceladas = excluded.canceladas;
end;
$$;

revoke execute on function public.billing_snapshot_metricas() from public, anon, authenticated;
grant execute on function public.billing_snapshot_metricas() to service_role;

create or replace function public.admin_gasto_salvar(p_mes date, p_valor numeric, p_nota text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  if p_valor is null or p_valor < 0 then
    raise exception 'Valor inválido';
  end if;

  insert into public.marketing_spend (mes, valor, nota)
  values (date_trunc('month', p_mes)::date, round(p_valor, 2), nullif(btrim(coalesce(p_nota, '')), ''))
  on conflict (mes) do update
    set valor = excluded.valor, nota = excluded.nota, atualizado_em = now();

  perform public.admin_registrar('gasto_marketing', null, jsonb_build_object('mes', date_trunc('month', p_mes)::date, 'valor', p_valor));
end;
$$;

create or replace function public.admin_metricas_saas()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_mrr numeric;
  v_ativas integer;
  v_inicio date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  v_serie jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  v_mrr := public.mrr_atual();
  select count(*) into v_ativas from public.subscriptions where status = 'active';

  with meses as (
    select g::date as mes,
           (g at time zone 'America/Sao_Paulo') as ini,
           ((g + interval '1 month') at time zone 'America/Sao_Paulo') as fim
    from generate_series(v_inicio::timestamp - interval '5 months', v_inicio::timestamp, interval '1 month') g
  ),
  calc as (
    select m.mes,
      (select count(*) from public.tenants t where t.created_at >= m.ini and t.created_at < m.fim) as cadastros,
      (select count(*) from public.subscriptions s where s.first_paid_at >= m.ini and s.first_paid_at < m.fim) as novos,
      (select count(*) from public.subscriptions s
        where s.first_paid_at is not null and s.canceled_at >= m.ini and s.canceled_at < m.fim) as cancelados,
      (select count(*) from public.subscriptions s
        where s.first_paid_at is not null and s.first_paid_at < m.ini
          and (s.canceled_at is null or s.canceled_at >= m.ini)) as base_inicio,
      (select ms.valor from public.marketing_spend ms where ms.mes = m.mes) as gasto
    from meses m
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'mes', c.mes, 'cadastros', c.cadastros, 'novos_pagantes', c.novos,
      'cancelados', c.cancelados, 'base_inicio', c.base_inicio, 'gasto', c.gasto
    ) order by c.mes
  ), '[]'::jsonb)
  into v_serie
  from calc c;

  return jsonb_build_object(
    'mrr', v_mrr,
    'arr', v_mrr * 12,
    'ativas', v_ativas,
    'arpu', case when v_ativas > 0 then round(v_mrr / v_ativas, 2) else null end,
    'serie', v_serie,
    'funil', jsonb_build_object(
      'cadastros_30d', (select count(*) from public.tenants where created_at > now() - interval '30 days'),
      'em_trial', (select count(*) from public.subscriptions where status = 'trialing'),
      'pagantes_historico', (select count(*) from public.subscriptions where first_paid_at is not null),
      'ativas', v_ativas,
      'inadimplentes', (select count(*) from public.subscriptions where status = 'past_due'),
      'canceladas', (select count(*) from public.subscriptions where status = 'canceled'),
      'cadastros_maduros', (
        select count(*) from public.tenants t where t.created_at < now() - interval '14 days'
      ),
      'convertidos_maduros', (
        select count(*) from public.tenants t
        join public.subscriptions s on s.tenant_id = t.id
        where t.created_at < now() - interval '14 days' and s.first_paid_at is not null
      )
    ),
    'snapshots', (
      select coalesce(jsonb_agg(jsonb_build_object('dia', x.dia, 'mrr', x.mrr) order by x.dia), '[]'::jsonb)
      from (select dia, mrr from public.mrr_snapshots order by dia desc limit 60) x
    )
  );
end;
$$;

create or replace function public.admin_saude()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hoje timestamptz := (date_trunc('day', now() at time zone 'America/Sao_Paulo')) at time zone 'America/Sao_Paulo';
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  return jsonb_build_object(
    'vendas_hoje', (select count(*) from public.sales where status::text = 'completed' and created_at >= v_hoje),
    'faturamento_hoje', (
      select coalesce(sum(total), 0) from public.sales where status::text = 'completed' and created_at >= v_hoje
    ),
    'lojas_vendendo_hoje', (
      select count(distinct tenant_id) from public.sales where status::text = 'completed' and created_at >= v_hoje
    ),
    'lojas_total', (select count(*) from public.tenants),
    'eventos_24h', (select count(*) from public.billing_events where recebido_em > now() - interval '24 hours'),
    'eventos_pendentes', (select count(*) from public.billing_events where processado_em is null),
    'ultimo_evento', (select max(recebido_em) from public.billing_events),
    'avisos_pendentes', (select count(*) from public.notification_outbox where status = 'pending'),
    'avisos_falhos_24h', (
      select count(*) from public.notification_outbox
      where status = 'failed' and created_at > now() - interval '24 hours'
    )
  );
end;
$$;

revoke execute on function public.admin_gasto_salvar(date, numeric, text) from public, anon;
revoke execute on function public.admin_metricas_saas() from public, anon;
revoke execute on function public.admin_saude() from public, anon;
grant execute on function public.admin_gasto_salvar(date, numeric, text) to authenticated;
grant execute on function public.admin_metricas_saas() to authenticated;
grant execute on function public.admin_saude() to authenticated;
