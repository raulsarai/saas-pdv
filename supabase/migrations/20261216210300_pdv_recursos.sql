-- Fase 3: recursos do PDV
insert into public.plano_recursos (recurso, area, nome, plano_minimo) values
  ('pdv.varejo', 'pdv', 'Venda no varejo', 'essencial'),
  ('pdv.atacado', 'pdv', 'Venda no atacado', 'pro'),
  ('pdv.busca', 'pdv', 'Busca por nome e SKU', 'essencial'),
  ('pdv.kits', 'pdv', 'Venda de kits', 'pro'),
  ('pdv.preco_manual', 'pdv', 'Preço manual por item', 'essencial'),
  ('pdv.multi_pagamento', 'pdv', 'Vários pagamentos na mesma venda', 'pro'),
  ('pdv.formas_pagamento', 'pdv', 'Formas de pagamento configuráveis', 'essencial'),
  ('pdv.desconto', 'pdv', 'Desconto na venda', 'essencial'),
  ('pdv.cliente_rapido', 'pdv', 'Cadastro rápido de cliente', 'essencial'),
  ('pdv.exigir_nome', 'pdv', 'Exigir nome do cliente', 'pro'),
  ('pdv.desc_funcionario', 'pdv', 'Desconto de funcionário', 'pro'),
  ('pdv.cortesia', 'pdv', 'Uso interno / cortesia', 'pro'),
  ('pdv.cashback', 'pdv', 'Cashback no PDV', 'pro'),
  ('pdv.promocoes', 'pdv', 'Promoções automáticas no PDV', 'pro'),
  ('pdv.comissao', 'pdv', 'Comissão do vendedor', 'scale'),
  ('pdv.cupom_tela', 'pdv', 'Cupom na tela', 'essencial'),
  ('pdv.impressao_termica', 'pdv', 'Impressão térmica do cupom', 'pro'),
  ('pdv.copiar_cupom', 'pdv', 'Copiar cupom para WhatsApp', 'essencial'),
  ('pdv.cancelar', 'pdv', 'Cancelar venda', 'essencial'),
  ('pdv.reabrir', 'pdv', 'Reabrir venda', 'pro'),
  ('pdv.pedidos_catalogo', 'pdv', 'Importar pedido do catálogo', 'pro'),
  ('pdv.modo_caixa', 'pdv', 'Modo caixa', 'essencial'),
  ('cli.completo', 'clientes', 'Cadastro completo de cliente', 'pro')
on conflict (recurso) do update
  set area = excluded.area,
      nome = excluded.nome,
      plano_minimo = excluded.plano_minimo;
