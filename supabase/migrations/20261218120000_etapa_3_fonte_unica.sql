-- Etapa 3: fonte única das regras de plano.
-- Segura para reaplicar.

-- 1) Correção de paridade com a matriz: cadastro completo é Pro, não Essencial.
update public.plano_recursos
set plano_minimo = 'pro'
where recurso = 'cli.completo'
  and plano_minimo <> 'pro';

-- 2) Limites numéricos iguais aos de src/app/lib/planos.ts.
insert into public.plano_limites (plano, produtos, fotos) values
  ('essencial', 100, 3),
  ('pro', 1000, 5),
  ('scale', null, 8)
on conflict (plano) do update
  set produtos = excluded.produtos,
      fotos = excluded.fotos;

-- 3) Operadores iguais aos da tabela plans.
update public.plans set limite_operadores = 1 where id = 'essencial';
update public.plans set limite_operadores = 3 where id = 'pro';
update public.plans set limite_operadores = null where id = 'scale';

-- 4) Conferência rápida: quantos recursos por plano.
create or replace view public.vw_plano_recursos_resumo as
select plano_minimo, count(*) as total
from public.plano_recursos
group by plano_minimo
order by plano_minimo;

revoke all on public.vw_plano_recursos_resumo from public, anon, authenticated;
