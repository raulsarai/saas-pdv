-- Fim de período: assinatura ativa cujo período venceu sem renovação deixa de ser regular.
-- (Anual no PIX acaba depois de 12 meses; anual no cartão acaba na 12ª cobrança.)

create or replace function public.expirar_periodos(p_tolerancia_dias integer default 3)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cancelados integer;
  v_atrasados integer;
begin
  update public.subscriptions
  set status = 'canceled',
      updated_at = now()
  where status = 'active'
    and cancel_at_period_end
    and current_period_end is not null
    and current_period_end < now();

  get diagnostics v_cancelados = row_count;

  update public.subscriptions
  set status = 'past_due',
      past_due_since = current_period_end,
      grace_ends_at = current_period_end + make_interval(days => p_tolerancia_dias),
      updated_at = now()
  where status = 'active'
    and not cancel_at_period_end
    and current_period_end is not null
    and current_period_end < now() - make_interval(days => p_tolerancia_dias);

  get diagnostics v_atrasados = row_count;

  return v_cancelados + v_atrasados;
end;
$$;

revoke execute on function public.expirar_periodos(integer) from public, anon, authenticated;
grant execute on function public.expirar_periodos(integer) to service_role;
