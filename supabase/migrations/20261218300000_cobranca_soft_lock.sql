-- Cobrança: estágios de bloqueio gradual, lembretes automáticos e lista de inadimplência.

-- ---------------------------------------------------------------------------
-- Estágio de cobrança de uma loja (fonte única para API, tela e painel).
--   ok        em dia
--   aviso     até 7 dias de atraso: tudo funciona, com aviso na tela
--   restrito  de 8 a 15 dias: PDV segue vendendo; configurações e relatórios bloqueados
--   bloqueado 16 dias ou mais (ou assinatura cancelada e vencida): só a tela de assinatura
-- ---------------------------------------------------------------------------
create or replace function public.estagio_cobranca(p_tenant_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_s public.subscriptions;
  v_desde timestamptz;
  v_dias integer;
begin
  select * into v_s from public.subscriptions where tenant_id = p_tenant_id;

  if not found then
    return jsonb_build_object('estagio', 'ok', 'dias_atraso', 0);
  end if;

  if v_s.status in ('active', 'exempt') then
    return jsonb_build_object('estagio', 'ok', 'dias_atraso', 0);
  end if;

  if v_s.status = 'trialing' then
    if coalesce(v_s.trial_ends_at, now() + interval '1 day') > now() then
      return jsonb_build_object('estagio', 'ok', 'dias_atraso', 0);
    end if;

    v_desde := v_s.trial_ends_at;
  elsif v_s.status = 'past_due' then
    v_desde := coalesce(v_s.past_due_since, v_s.current_period_end, now());
  else
    if v_s.current_period_end > now() then
      return jsonb_build_object('estagio', 'ok', 'dias_atraso', 0);
    end if;

    v_desde := coalesce(v_s.current_period_end, v_s.canceled_at, now());

    return jsonb_build_object(
      'estagio', 'bloqueado',
      'dias_atraso', greatest(0, floor(extract(epoch from (now() - v_desde)) / 86400))::integer
    );
  end if;

  v_dias := greatest(0, floor(extract(epoch from (now() - v_desde)) / 86400))::integer;

  return jsonb_build_object(
    'estagio', case when v_dias <= 7 then 'aviso' when v_dias <= 15 then 'restrito' else 'bloqueado' end,
    'dias_atraso', v_dias
  );
end;
$$;

revoke execute on function public.estagio_cobranca(uuid) from public, anon, authenticated;
grant execute on function public.estagio_cobranca(uuid) to service_role;

-- A tela passa a receber o estágio junto com a assinatura.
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
    'operadoresUsados', v_usados,
    'operadoresLimite', v_plano.limite_operadores,
    'cancelamentoAgendado', v_assinatura.cancel_at_period_end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Lembretes de cobrança por e-mail.
-- ---------------------------------------------------------------------------
alter table public.notification_outbox drop constraint if exists notification_outbox_kind_check;

alter table public.notification_outbox
  add constraint notification_outbox_kind_check
  check (kind = any (array['confirmation', 'reminder', 'canceled', 'rescheduled', 'waitlist', 'inactive', 'billing_reminder']));

create table if not exists public.billing_reminders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  marco text not null,
  referencia date not null,
  origem text not null default 'auto' check (origem in ('auto', 'manual')),
  enviado_por uuid,
  created_at timestamptz not null default now(),
  unique (tenant_id, marco, referencia)
);

create index if not exists billing_reminders_tenant_idx on public.billing_reminders (tenant_id, created_at desc);

alter table public.billing_reminders enable row level security;
revoke all on public.billing_reminders from anon, authenticated;

create or replace function public.billing_mensagem(
  p_marco text,
  p_nome text,
  p_dias integer,
  p_link text,
  p_teste boolean
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_assunto text;
  v_corpo text;
  v_fim text := E'\n\nSe precisar de ajuda, é só responder este e-mail.\nEquipe LumosPDV';
begin
  if p_marco = 'trial_d3' then
    v_assunto := 'Seu teste grátis termina em 3 dias';
    v_corpo := format(E'Olá! O teste grátis do LumosPDV da loja %s termina em 3 dias.\n\nPara continuar usando sem interrupção, escolha seu plano:\n%s', p_nome, p_link);
  elsif p_marco = 'trial_d1' then
    v_assunto := 'Seu teste grátis termina amanhã';
    v_corpo := format(E'Olá! O teste grátis do LumosPDV da loja %s termina amanhã.\n\nEscolha seu plano para não perder o acesso aos recursos:\n%s', p_nome, p_link);
  elsif p_marco = 'atraso_d0' and p_teste then
    v_assunto := 'Seu teste terminou. Escolha um plano para continuar';
    v_corpo := format(E'Olá! O teste grátis da loja %s terminou.\n\nVocê tem mais 7 dias com acesso normal para escolher seu plano:\n%s', p_nome, p_link);
  elsif p_marco = 'atraso_d0' then
    v_assunto := 'Não identificamos o pagamento da sua assinatura';
    v_corpo := format(E'Olá! Ainda não identificamos o pagamento da assinatura da loja %s.\n\nRegularize em até 7 dias sem nenhuma restrição:\n%s', p_nome, p_link);
  elsif p_marco = 'atraso_d5' then
    v_assunto := 'Sua assinatura continua pendente';
    v_corpo := format(E'Olá! A assinatura da loja %s continua pendente.\n\nEm 3 dias, configurações e relatórios serão bloqueados. O PDV segue vendendo normalmente.\n\nRegularize aqui:\n%s', p_nome, p_link);
  elsif p_marco = 'atraso_d8' then
    v_assunto := 'Configurações e relatórios bloqueados';
    v_corpo := format(E'Olá! A assinatura da loja %s segue em atraso e configurações e relatórios foram bloqueados.\n\nO PDV continua vendendo por mais %s dia(s). Depois disso, o acesso será bloqueado.\n\nRegularize aqui:\n%s', p_nome, greatest(0, 16 - p_dias), p_link);
  elsif p_marco = 'atraso_d13' then
    v_assunto := 'Seu acesso será bloqueado em 3 dias';
    v_corpo := format(E'Olá! Em 3 dias o acesso da loja %s será bloqueado por falta de pagamento.\n\nPara evitar interrupção no PDV, regularize agora:\n%s', p_nome, p_link);
  else
    v_assunto := 'Sobre a assinatura do LumosPDV';
    v_corpo := format(E'Olá! Passando para falar da assinatura da loja %s no LumosPDV.\n\nVocê pode ver a situação e regularizar aqui:\n%s', p_nome, p_link);
  end if;

  return jsonb_build_object('assunto', v_assunto, 'corpo', v_corpo || v_fim);
end;
$$;

revoke execute on function public.billing_mensagem(text, text, integer, text, boolean) from public, anon, authenticated;
grant execute on function public.billing_mensagem(text, text, integer, text, boolean) to service_role;

-- Chamada diária pelo cron: enfileira os lembretes que ainda não foram enviados.
create or replace function public.billing_enfileirar_lembretes(p_url text default '')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_marco text;
  v_ref date;
  v_dias integer;
  v_msg jsonb;
  v_link text := rtrim(coalesce(p_url, ''), '/') || '/configuracoes/assinatura';
  v_total integer := 0;
begin
  for r in
    select t.id as tenant_id, t.name as nome,
           (select u.email::text from auth.users u where u.id = t.owner_user_id) as email,
           s.status, s.trial_ends_at, s.past_due_since, s.current_period_end, s.first_paid_at,
           public.estagio_cobranca(t.id) as est
    from public.tenants t
    join public.subscriptions s on s.tenant_id = t.id
    where s.status in ('trialing', 'past_due')
      and t.inactive_at is null
  loop
    continue when r.email is null;

    v_marco := null;

    if r.status = 'trialing' then
      continue when r.trial_ends_at is null or r.trial_ends_at <= now();

      v_dias := ceil(extract(epoch from (r.trial_ends_at - now())) / 86400)::integer;
      v_ref := r.trial_ends_at::date;

      if v_dias <= 1 then
        v_marco := 'trial_d1';
      elsif v_dias <= 3 then
        v_marco := 'trial_d3';
      end if;
    else
      v_dias := coalesce((r.est ->> 'dias_atraso')::integer, 0);
      v_ref := coalesce(r.past_due_since, r.trial_ends_at, r.current_period_end, now())::date;

      v_marco := case
        when v_dias >= 13 then 'atraso_d13'
        when v_dias >= 8 then 'atraso_d8'
        when v_dias >= 5 then 'atraso_d5'
        else 'atraso_d0'
      end;
    end if;

    continue when v_marco is null;

    insert into public.billing_reminders (tenant_id, marco, referencia, origem)
    values (r.tenant_id, v_marco, v_ref, 'auto')
    on conflict (tenant_id, marco, referencia) do nothing;

    continue when not found;

    v_msg := public.billing_mensagem(v_marco, r.nome, v_dias, v_link, r.first_paid_at is null);

    insert into public.notification_outbox (tenant_id, channel, kind, destination, subject, body)
    values (r.tenant_id, 'email', 'billing_reminder', r.email, v_msg ->> 'assunto', v_msg ->> 'corpo');

    v_total := v_total + 1;
  end loop;

  return v_total;
end;
$$;

revoke execute on function public.billing_enfileirar_lembretes(text) from public, anon, authenticated;
grant execute on function public.billing_enfileirar_lembretes(text) to service_role;

-- ---------------------------------------------------------------------------
-- Painel: lista de inadimplência e lembrete manual.
-- ---------------------------------------------------------------------------
create or replace function public.admin_inadimplencia()
returns table (
  tenant_id uuid,
  loja text,
  slug text,
  email_dono text,
  telefone text,
  situacao text,
  plano text,
  estagio text,
  dias_atraso integer,
  valor_vencido numeric,
  faturas_vencidas bigint,
  link_fatura text,
  trial_fim timestamptz,
  ultimo_lembrete timestamptz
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
  select t.id, t.name, t.slug, u.email::text, t.phone,
         case
           when e.estagio = 'ok' then 'teste_acabando'
           when s.status = 'canceled' then 'cancelada'
           when s.first_paid_at is null then 'teste_expirado'
           else 'pagamento_atrasado'
         end,
         s.plan_id, e.estagio, e.dias,
         (select coalesce(sum(i.amount), 0) from public.billing_invoices i
           where i.tenant_id = t.id and i.status = 'overdue'),
         (select count(*) from public.billing_invoices i
           where i.tenant_id = t.id and i.status = 'overdue'),
         (select i.invoice_url from public.billing_invoices i
           where i.tenant_id = t.id and i.status in ('overdue', 'pending')
           order by i.due_date limit 1),
         s.trial_ends_at,
         (select max(r.created_at) from public.billing_reminders r where r.tenant_id = t.id)
  from public.tenants t
  join public.subscriptions s on s.tenant_id = t.id
  left join auth.users u on u.id = t.owner_user_id
  cross join lateral (
    select q.x ->> 'estagio' as estagio, (q.x ->> 'dias_atraso')::integer as dias
    from (select public.estagio_cobranca(t.id) as x) q
  ) e
  where e.estagio <> 'ok'
     or (s.status = 'trialing' and s.trial_ends_at between now() and now() + interval '7 days')
  order by (e.estagio = 'ok'), e.dias desc, t.created_at;
end;
$$;

create or replace function public.admin_enviar_lembrete(p_tenant_id uuid, p_url text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_nome text;
  v_msg jsonb;
  v_link text := rtrim(coalesce(p_url, ''), '/') || '/configuracoes/assinatura';
begin
  if not public.is_platform_staff() then
    raise exception 'Acesso negado';
  end if;

  select u.email::text, t.name into v_email, v_nome
  from public.tenants t
  left join auth.users u on u.id = t.owner_user_id
  where t.id = p_tenant_id;

  if not found then
    raise exception 'Loja não encontrada';
  end if;

  if v_email is null then
    raise exception 'Loja sem e-mail do responsável';
  end if;

  insert into public.billing_reminders (tenant_id, marco, referencia, origem, enviado_por)
  values (p_tenant_id, 'manual', current_date, 'manual', auth.uid())
  on conflict (tenant_id, marco, referencia) do nothing;

  if not found then
    raise exception 'Já foi enviado um lembrete hoje para esta loja';
  end if;

  v_msg := public.billing_mensagem('manual', v_nome, 0, v_link, false);

  insert into public.notification_outbox (tenant_id, channel, kind, destination, subject, body)
  values (p_tenant_id, 'email', 'billing_reminder', v_email, v_msg ->> 'assunto', v_msg ->> 'corpo');

  perform public.admin_registrar('enviar_lembrete', p_tenant_id, jsonb_build_object('destino', v_email));
end;
$$;

revoke execute on function public.admin_inadimplencia() from public, anon;
revoke execute on function public.admin_enviar_lembrete(uuid, text) from public, anon;
grant execute on function public.admin_inadimplencia() to authenticated;
grant execute on function public.admin_enviar_lembrete(uuid, text) to authenticated;
