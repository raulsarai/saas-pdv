-- Fase 7: Estoque e compras (Pro), Comissões e Agenda (Scale)
insert into public.plano_recursos (recurso, area, nome, plano_minimo) values
  ('estoque.insumos', 'estoque', 'Insumos (matéria-prima)', 'pro'),
  ('estoque.fornecedores', 'estoque', 'Fornecedores', 'pro'),
  ('estoque.compras', 'estoque', 'Compras e entrada de mercadoria', 'pro'),
  ('estoque.promocoes', 'estoque', 'Promoções', 'pro'),
  ('estoque.reposicao', 'estoque', 'Sugestão de reposição', 'pro'),
  ('comissoes.modulo', 'comissoes', 'Comissões', 'scale'),
  ('agenda.modulo', 'agenda', 'Agenda e serviços', 'scale')
on conflict (recurso) do update
  set area = excluded.area,
      nome = excluded.nome,
      plano_minimo = excluded.plano_minimo;
