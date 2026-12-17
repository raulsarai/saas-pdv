-- Fase 6 (revisada): Essencial cadastra o cliente por inteiro.
-- Pro: aniversário, consentimento de promoções, histórico, aniversariantes, inativos e fidelidade.
insert into public.plano_recursos (recurso, area, nome, plano_minimo) values
  ('cli.completo', 'clientes', 'Cadastro completo de cliente', 'essencial'),
  ('cli.nascimento', 'clientes', 'Aniversário do cliente', 'pro'),
  ('cli.marketing', 'clientes', 'Consentimento de promoções e novidades', 'pro'),
  ('cli.historico', 'clientes', 'Histórico de compras do cliente', 'pro'),
  ('cli.aniversariantes', 'clientes', 'Aniversariantes', 'pro'),
  ('cli.inativos', 'clientes', 'Clientes inativos', 'pro'),
  ('cli.fidelidade', 'clientes', 'Fidelidade e cashback', 'pro')
on conflict (recurso) do update
  set area = excluded.area,
      nome = excluded.nome,
      plano_minimo = excluded.plano_minimo;
