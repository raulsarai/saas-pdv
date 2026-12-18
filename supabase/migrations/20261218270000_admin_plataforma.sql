-- Ações do painel da plataforma.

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
end;
$$;

revoke execute on function public.admin_estender_trial(uuid, integer) from public, anon;
revoke execute on function public.admin_isentar(uuid) from public, anon;
grant execute on function public.admin_estender_trial(uuid, integer) to authenticated;
grant execute on function public.admin_isentar(uuid) to authenticated;
