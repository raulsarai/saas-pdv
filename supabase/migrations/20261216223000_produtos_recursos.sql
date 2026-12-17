-- Fase 5: recursos de Produtos
insert into public.plano_recursos (recurso, area, nome, plano_minimo) values
  ('prod.recorte', 'produtos', 'Editor de recorte de imagem', 'pro'),
  ('prod.kits', 'produtos', 'Kits (produto composto)', 'pro'),
  ('prod.insumos', 'produtos', 'Ficha técnica com insumos', 'pro'),
  ('prod.fornecedores', 'produtos', 'Fornecedores por produto', 'pro'),
  ('prod.importacao', 'produtos', 'Importação de produtos por planilha', 'pro'),
  ('prod.atualizacao_massa', 'produtos', 'Atualização em massa por planilha', 'pro'),
  ('prod.atacado', 'produtos', 'Preço de atacado no cadastro', 'pro')
on conflict (recurso) do update
  set area = excluded.area,
      nome = excluded.nome,
      plano_minimo = excluded.plano_minimo;
