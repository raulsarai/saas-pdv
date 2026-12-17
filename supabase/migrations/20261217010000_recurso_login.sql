-- Recurso da tela de login personalizada (Pro), conforme a matriz
insert into public.plano_recursos (recurso, area, nome, plano_minimo)
select 'equipe.login', 'equipe', 'Tela de login personalizada', 'pro'
where not exists (
  select 1 from public.plano_recursos where recurso = 'equipe.login'
);
