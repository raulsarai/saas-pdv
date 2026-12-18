-- Administração da plataforma: inativar/reativar loja e zerar dados.

alter table public.tenants
  add column if not exists inactive_at timestamptz,
  add column if not exists inactive_reason text;

-- Registro das ações do administrador da plataforma (sem acesso pelo app).
create table if not exists public.admin_audit (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid,
  tenant_id uuid,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;

create or replace function public.admin_registrar(p_acao text, p_tenant_id uuid, p_detalhes jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.admin_audit (admin_user_id, tenant_id, action, details)
  values (auth.uid(), p_tenant_id, p_acao, coalesce(p_detalhes, '{}'::jsonb));
$$;

revoke execute on function public.admin_registrar(text, uuid, jsonb) from public, anon, authenticated;

-- Loja inativa não acessa o sistema (nem pelas políticas do banco).
create or replace function public.pode_acessar_tenant(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when coalesce(auth.role(), '') = 'service_role' then true
    when coalesce(auth.role(), '') = 'anon' then false
    when auth.uid() is null then coalesce(auth.role(), '') = ''
    else exists (
      select 1
      from public.tenant_members tm
      where tm.tenant_id = p_tenant_id
        and tm.user_id = auth.uid()
    ) and not exists (
      select 1
      from public.tenants t
      where t.id = p_tenant_id
        and t.inactive_at is not null
    )
  end;
$$;

create or replace function public.admin_inativar_loja(p_tenant_id uuid, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  update public.tenants
  set inactive_at = now(),
      inactive_reason = nullif(trim(coalesce(p_motivo, '')), '')
  where id = p_tenant_id;

  if not found then
    raise exception 'Loja não encontrada';
  end if;

  perform public.admin_registrar('inativar_loja', p_tenant_id, jsonb_build_object('motivo', p_motivo));
end;
$$;

create or replace function public.admin_reativar_loja(p_tenant_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  update public.tenants
  set inactive_at = null,
      inactive_reason = null
  where id = p_tenant_id;

  if not found then
    raise exception 'Loja não encontrada';
  end if;

  perform public.admin_registrar('reativar_loja', p_tenant_id, '{}'::jsonb);
end;
$$;

-- Apaga cadastros e movimento da loja. Mantém a loja, a equipe, os papéis,
-- as configurações, a assinatura, as faturas e a auditoria.
create or replace function public.admin_zerar_dados(
  p_tenant_id uuid,
  p_confirmacao text,
  p_forcar boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
  v_status text;
  v_tabelas text[] := array['appointment_deposits', 'appointment_items', 'appointment_status_log', 'appointments', 'waitlist', 'time_blocks', 'professional_hours', 'professional_services', 'calendar_connections', 'commission_payouts', 'sale_commissions', 'commission_rules', 'cashback_movimentos', 'sale_prints', 'sale_item_components', 'sale_payments', 'sale_items', 'sales', 'cash_session_counts', 'cash_session_movements', 'cash_sessions', 'cash_movements', 'cash_registers', 'catalog_order_items', 'catalog_orders', 'campaign_queue', 'campaign_automations', 'campaigns', 'notification_outbox', 'stock_losses', 'purchase_items', 'purchases', 'product_kit_items', 'product_materials', 'product_suppliers', 'product_variants', 'products', 'attribute_options', 'attributes', 'subcategories', 'categories', 'materials', 'suppliers', 'promotions', 'services', 'service_categories', 'professionals', 'customers'];
  v_tab text;
  v_passada integer;
  v_pendente boolean;
  v_erro text;
  v_n bigint;
  v_resumo jsonb := '{}'::jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  select slug into v_slug from public.tenants where id = p_tenant_id;

  if v_slug is null then
    raise exception 'Loja não encontrada';
  end if;

  if lower(trim(coalesce(p_confirmacao, ''))) <> lower(v_slug) then
    raise exception 'A confirmação não confere com o endereço da loja';
  end if;

  select status into v_status from public.subscriptions where tenant_id = p_tenant_id;

  if v_status in ('active', 'past_due') and not coalesce(p_forcar, false) then
    raise exception 'Loja com assinatura paga. Marque a confirmação extra para zerar mesmo assim';
  end if;

  for v_passada in 1..8 loop
    v_pendente := false;

    foreach v_tab in array v_tabelas loop
      begin
        execute format('delete from public.%I where tenant_id = $1', v_tab) using p_tenant_id;
        get diagnostics v_n = row_count;

        if v_n > 0 then
          v_resumo := jsonb_set(
            v_resumo,
            array[v_tab],
            to_jsonb(coalesce((v_resumo ->> v_tab)::bigint, 0) + v_n)
          );
        end if;
      exception
        when foreign_key_violation or raise_exception then
          v_pendente := true;
          v_erro := sqlerrm;
      end;
    end loop;

    exit when not v_pendente;
  end loop;

  if v_pendente then
    raise exception 'Não foi possível apagar tudo: %', v_erro;
  end if;

  insert into public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  values (p_tenant_id, auth.uid(), 'plataforma.zerar_dados', 'tenant', p_tenant_id, v_resumo);

  perform public.admin_registrar('zerar_dados', p_tenant_id, jsonb_build_object('apagados', v_resumo, 'forcado', p_forcar));

  return v_resumo;
end;
$$;

-- Ações anteriores passam a ficar registradas.
create or replace function public.admin_estender_trial(p_tenant_id uuid, p_dias integer)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fim timestamptz;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  if p_dias is null or p_dias < 1 or p_dias > 365 then
    raise exception 'Prazo inválido';
  end if;

  update public.subscriptions
  set status = 'trialing',
      trial_ends_at = greatest(coalesce(trial_ends_at, now()), now()) + make_interval(days => p_dias),
      cancel_at_period_end = false,
      canceled_at = null,
      updated_at = now()
  where tenant_id = p_tenant_id
  returning trial_ends_at into v_fim;

  if v_fim is null then
    raise exception 'Loja sem assinatura';
  end if;

  perform public.admin_registrar('estender_trial', p_tenant_id, jsonb_build_object('dias', p_dias, 'trial_fim', v_fim));

  return v_fim;
end;
$$;

create or replace function public.admin_isentar(p_tenant_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado';
  end if;

  update public.subscriptions
  set status = 'exempt',
      cancel_at_period_end = false,
      updated_at = now()
  where tenant_id = p_tenant_id;

  if not found then
    raise exception 'Loja sem assinatura';
  end if;

  perform public.admin_registrar('isentar', p_tenant_id, '{}'::jsonb);
end;
$$;

-- A lista do painel passa a informar se a loja está inativa.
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
  inativa_em timestamptz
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
           where i.tenant_id = t.id and i.status in ('confirmed', 'received')),
         t.inactive_at
  from public.tenants t
  join public.subscriptions s on s.tenant_id = t.id
  join public.plans p on p.id = s.plan_id
  left join auth.users u on u.id = t.owner_user_id
  order by t.created_at desc;
end;
$$;

revoke execute on function public.admin_inativar_loja(uuid, text) from public, anon;
revoke execute on function public.admin_reativar_loja(uuid) from public, anon;
revoke execute on function public.admin_zerar_dados(uuid, text, boolean) from public, anon;
revoke execute on function public.admin_clientes() from public, anon;

grant execute on function public.admin_inativar_loja(uuid, text) to authenticated;
grant execute on function public.admin_reativar_loja(uuid) to authenticated;
grant execute on function public.admin_zerar_dados(uuid, text, boolean) to authenticated;
grant execute on function public.admin_clientes() to authenticated;
