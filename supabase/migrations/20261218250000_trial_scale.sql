-- Trial de 14 dias com todos os recursos do plano Scale.
-- O plano gravado em subscriptions.plan_id passa a ser o plano que a pessoa pretende assinar depois do teste.

create or replace function public.plano_efetivo(p_tenant_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when s.status in ('active', 'exempt', 'past_due') then s.plan_id
    when s.status = 'trialing' and s.trial_ends_at > now() then 'scale'
    when s.status = 'canceled' and s.current_period_end > now() then s.plan_id
    else 'essencial'
  end
  from public.subscriptions s
  where s.tenant_id = p_tenant_id
    and exists (
      select 1 from public.tenant_members tm
      where tm.tenant_id = p_tenant_id and tm.user_id = auth.uid()
    )
$$;

create or replace function public.plano_efetivo_interno(p_tenant_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select case
        when s.status in ('active', 'exempt', 'past_due') then s.plan_id
        when s.status = 'trialing' and s.trial_ends_at > now() then 'scale'
        when s.status = 'canceled' and s.current_period_end > now() then s.plan_id
        else 'essencial'
      end
      from public.subscriptions s
      where s.tenant_id = p_tenant_id
    ),
    'essencial'
  );
$$;

-- O limite de equipe também segue o plano efetivo (no teste, o do Scale).
create or replace function public.limite_operadores(p_tenant_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select p.limite_operadores
  from public.subscriptions s
  join public.plans p on p.id = public.plano_efetivo_interno(p_tenant_id)
  where s.tenant_id = p_tenant_id
    and public.pode_acessar_tenant(p_tenant_id);
$$;

-- A assinatura mostrada ao app descreve o plano efetivo (menus, limites) e informa o plano escolhido.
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
    'operadoresUsados', v_usados,
    'operadoresLimite', v_plano.limite_operadores,
    'cancelamentoAgendado', v_assinatura.cancel_at_period_end
  );
end;
$$;
