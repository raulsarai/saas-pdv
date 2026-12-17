-- Perdas de estoque e cortesia passam para o plano Scale
update public.plano_recursos
   set plano_minimo = 'scale'
 where recurso in ('pdv.cortesia', 'rel.uso_interno', 'rel.perdas');

insert into public.plano_recursos (recurso, area, nome, plano_minimo) values
  ('estoque.perdas', 'estoque', 'Perdas de estoque', 'scale')
on conflict (recurso) do update
  set area = excluded.area,
      nome = excluded.nome,
      plano_minimo = excluded.plano_minimo;
