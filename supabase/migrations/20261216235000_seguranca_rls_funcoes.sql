-- Fase 11: segurança do banco
-- 1) plano_recursos: RLS ligado, leitura só para usuários logados, escrita só pelo servidor
alter table public.plano_recursos enable row level security;
alter table public.plano_recursos force row level security;

drop policy if exists plano_recursos_leitura on public.plano_recursos;

create policy plano_recursos_leitura on public.plano_recursos
  for select to authenticated using (true);

revoke all on table public.plano_recursos from anon;
revoke insert, update, delete on table public.plano_recursos from authenticated;
grant select on table public.plano_recursos to authenticated;

-- 2) Funções de gatilho não devem ser chamadas como RPC por ninguém de fora
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in (
        'creditar_cashback_da_venda',
        'debitar_cashback_da_venda',
        'estornar_cashback_da_venda',
        'criar_assinatura_trial',
        'vincular_cliente_da_venda',
        'validar_limite_operadores',
        'proteger_promocao_com_vendas',
        'impedir_alteracao_auditoria'
      )
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- 3) Consultas por loja: fechadas para visitantes sem login,
--    exceto se alguma política de RLS depender da função (aí fica como está)
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in (
        'assinatura_regular',
        'limite_operadores',
        'vagas_operadores',
        'restricted_professional_id'
      )
  loop
    if not exists (
      select 1
      from pg_policies
      where schemaname = 'public'
        and (coalesce(qual, '') || coalesce(with_check, '')) ~ ('\m' || f.proname || '\M')
    ) then
      execute format('revoke execute on function %s from public, anon', f.sig);
      execute format('grant execute on function %s to authenticated, service_role', f.sig);
    end if;
  end loop;
end $$;
