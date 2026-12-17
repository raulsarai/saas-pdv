-- Fase 13: bloqueio por plano direto no banco (vale para API, RPC e qualquer outro caminho)
-- Regra: bloqueia só INSERT novo. Editar e cancelar o que já existe continua liberado.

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
        when s.status = 'trialing' and s.trial_ends_at > now() then 'pro'
        when s.status = 'canceled' and s.current_period_end > now() then s.plan_id
        else 'essencial'
      end
      from public.subscriptions s
      where s.tenant_id = p_tenant_id
    ),
    'essencial'
  );
$$;

create or replace function public.exigir_plano_minimo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_minimo text := tg_argv[0];
  v_plano text;
begin
  if tg_table_name = 'custom_roles' then
    if new.is_system then
      return new;
    end if;
  end if;

  v_plano := public.plano_efetivo_interno(new.tenant_id);

  if (v_minimo = 'scale' and v_plano <> 'scale')
     or (v_minimo = 'pro' and v_plano not in ('pro', 'scale')) then
    raise exception 'Recurso disponível no plano %.', upper(v_minimo) using errcode = '42501';
  end if;

  return new;
end;
$$;

create or replace function public.validar_limite_clientes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plano text := public.plano_efetivo_interno(new.tenant_id);
  v_limite integer;
begin
  v_limite := case v_plano when 'essencial' then 300 when 'pro' then 3000 else null end;

  if v_limite is not null
     and (select count(*) from public.customers where tenant_id = new.tenant_id) >= v_limite then
    raise exception 'Seu plano permite até % clientes cadastrados.', v_limite using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.plano_efetivo_interno(uuid) from public, anon, authenticated;
revoke all on function public.exigir_plano_minimo() from public, anon, authenticated;
revoke all on function public.validar_limite_clientes() from public, anon, authenticated;

do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('services', 'scale'),
      ('professionals', 'scale'),
      ('appointments', 'scale'),
      ('time_blocks', 'scale'),
      ('waitlist', 'scale'),
      ('commission_rules', 'scale'),
      ('commission_settings', 'scale'),
      ('commission_payouts', 'scale'),
      ('stock_losses', 'scale'),
      ('whatsapp_settings', 'scale'),
      ('payment_gateway_settings', 'scale'),
      ('calendar_connections', 'scale'),
      ('campaign_automations', 'scale'),
      ('custom_roles', 'scale'),
      ('materials', 'pro'),
      ('promotions', 'pro'),
      ('catalog_orders', 'pro')
    ) as t(tabela, minimo)
  loop
    if to_regclass('public.' || r.tabela) is not null then
      execute format('drop trigger if exists trg_plano_minimo on public.%I', r.tabela);
      execute format(
        'create trigger trg_plano_minimo before insert on public.%I for each row execute function public.exigir_plano_minimo(%L)',
        r.tabela,
        r.minimo
      );
    end if;
  end loop;
end $$;

drop trigger if exists trg_limite_clientes on public.customers;

create trigger trg_limite_clientes
  before insert on public.customers
  for each row execute function public.validar_limite_clientes();
