-- Fase 6: recursos de Clientes e Fidelidade
insert into public.plano_recursos (recurso, area, nome, plano_minimo) values
  ('cli.historico', 'clientes', 'Histórico de compras do cliente', 'pro'),
  ('cli.aniversariantes', 'clientes', 'Aniversariantes', 'pro'),
  ('cli.inativos', 'clientes', 'Clientes inativos', 'pro'),
  ('cli.fidelidade', 'clientes', 'Fidelidade e cashback', 'pro')
on conflict (recurso) do update
  set area = excluded.area,
      nome = excluded.nome,
      plano_minimo = excluded.plano_minimo;
