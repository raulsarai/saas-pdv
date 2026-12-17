-- Fase 4: recursos do catálogo público
insert into public.plano_recursos (recurso, area, nome, plano_minimo) values
  ('catalogo.vitrine', 'catalogo', 'Catálogo público (vitrine)', 'essencial'),
  ('catalogo.whatsapp', 'catalogo', 'Botão de WhatsApp no catálogo', 'pro'),
  ('catalogo.pedidos', 'catalogo', 'Pedidos e carrinho no catálogo', 'pro'),
  ('catalogo.reserva', 'catalogo', 'Reserva de estoque e fila de pedidos', 'pro')
on conflict (recurso) do update
  set area = excluded.area,
      nome = excluded.nome,
      plano_minimo = excluded.plano_minimo;
