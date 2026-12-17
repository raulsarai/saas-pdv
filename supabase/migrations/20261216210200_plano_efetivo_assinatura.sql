-- Plano efetivo lendo a assinatura real (public.subscriptions).
-- Remove a tabela provisória tenant_planos e a função meu_plano() da fase 1.

drop function if exists public.meu_plano();
drop table if exists public.tenant_planos;

create or replace function public.plano_efetivo(p_tenant_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when s.status in ('active', 'exempt', 'past_due') then s.plan_id
    when s.status = 'trialing' and s.trial_ends_at > now() then 'pro'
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

revoke all on function public.plano_efetivo(uuid) from public, anon;
grant execute on function public.plano_efetivo(uuid) to authenticated;
