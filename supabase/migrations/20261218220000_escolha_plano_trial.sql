-- Escolha do plano durante o trial (etapa depois do cadastro).

alter table public.subscriptions
  add column if not exists plan_chosen_at timestamptz;

-- Lojas que já existem não precisam passar pela escolha.
update public.subscriptions
set plan_chosen_at = created_at
where plan_chosen_at is null;

create or replace function public.escolher_plano_trial(p_tenant_id uuid, p_plano text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.tenant_members m
    where m.tenant_id = p_tenant_id and m.user_id = auth.uid() and m.role = 'owner'
  ) then
    raise exception 'Somente o proprietário escolhe o plano';
  end if;

  if not exists (select 1 from public.plans where id = p_plano and ativo) then
    raise exception 'Plano inválido';
  end if;

  update public.subscriptions
  set plan_id = p_plano,
      plan_chosen_at = now(),
      updated_at = now()
  where tenant_id = p_tenant_id
    and status = 'trialing';

  if not found then
    raise exception 'O plano só pode ser escolhido durante o período de teste';
  end if;
end;
$$;

revoke execute on function public.escolher_plano_trial(uuid, text) from public, anon;
grant execute on function public.escolher_plano_trial(uuid, text) to authenticated;
