-- Fase 2: recursos de Relatórios
insert into public.plano_recursos (recurso, area, nome, plano_minimo) values
  ('rel.vendas',        'relatorios', 'Relatório de vendas',                 'essencial'),
  ('rel.lucro',         'relatorios', 'Relatório de lucro',                  'essencial'),
  ('rel.clientes',      'relatorios', 'Relatório de clientes',               'essencial'),
  ('rel.cancelamentos', 'relatorios', 'Relatório de cancelamentos',          'essencial'),
  ('rel.caixa',         'relatorios', 'Relatório de caixa',                  'essencial'),
  ('rel.cmv',           'relatorios', 'Relatório de CMV',                    'pro'),
  ('rel.estoque',       'relatorios', 'Relatório de estoque',                'pro'),
  ('rel.uso_interno',   'relatorios', 'Relatório de uso interno / cortesia', 'pro'),
  ('rel.perdas',        'relatorios', 'Relatório de perdas',                 'pro'),
  ('rel.promocoes',     'relatorios', 'Relatório de promoções',              'pro'),
  ('rel.reposicao',     'relatorios', 'Relatório de reposição',              'pro'),
  ('rel.fidelidade',    'relatorios', 'Fidelidade e cashback',               'pro'),
  ('rel.curva_abc',     'relatorios', 'Curva ABC',                           'scale'),
  ('rel.comissoes',     'relatorios', 'Comissões',                           'scale')
on conflict (recurso) do update
  set area = excluded.area,
      nome = excluded.nome,
      plano_minimo = excluded.plano_minimo;
