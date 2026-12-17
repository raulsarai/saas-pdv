-- Fase 8: Caixa, Integrações e Equipe
insert into public.plano_recursos (recurso, area, nome, plano_minimo) values
  ('caixa.por_forma', 'caixa', 'Fechamento conferindo cada forma de pagamento', 'pro'),
  ('integ.whatsapp', 'integracoes', 'WhatsApp (notificações)', 'scale'),
  ('integ.pagamentos', 'integracoes', 'Pagamentos online', 'scale'),
  ('integ.google_agenda', 'integracoes', 'Google Agenda', 'scale'),
  ('equipe.papeis', 'equipe', 'Papéis e permissões personalizados', 'scale'),
  ('equipe.auditoria', 'equipe', 'Auditoria', 'pro')
on conflict (recurso) do update
  set area = excluded.area,
      nome = excluded.nome,
      plano_minimo = excluded.plano_minimo;
