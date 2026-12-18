-- Etapa 5A: hardening.
-- Fecha o search_path da única função pública fora do padrão.

alter function public.restricted_professional_id(uuid)
  set search_path = '';

revoke all on function public.restricted_professional_id(uuid) from public;
grant execute on function public.restricted_professional_id(uuid) to anon, authenticated;
