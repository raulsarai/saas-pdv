-- Correção: plans.modulos é text[], não jsonb.
-- Remove dos planos o que a matriz não permite e garante o Scale completo.

update public.plans
set modulos = array_remove(array_remove(modulos, 'agenda'), 'perdas')
where id = 'pro';

update public.plans
set modulos = array_remove(array_remove(modulos, 'papeis'), 'auditoria')
where id = 'essencial';

update public.plans
set modulos = (
  select array_agg(distinct valor order by valor)
  from unnest(modulos || array['agenda', 'perdas', 'papeis', 'auditoria', 'comissoes']) as t(valor)
)
where id = 'scale';
