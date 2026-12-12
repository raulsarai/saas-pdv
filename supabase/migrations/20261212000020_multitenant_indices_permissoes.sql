-- Fase 1 multi-tenant: fecha funções para o anônimo e cria índices de tenant

-- 1. Funções que não devem ser executáveis por quem não está logado
REVOKE ALL ON FUNCTION public.is_tenant_admin(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.user_tenant_ids() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_tenant_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_tenant_ids() TO authenticated;

-- 2. Índices em tenant_id nas tabelas apontadas pelo diagnóstico
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant
  ON public.audit_logs (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cash_movements_tenant
  ON public.cash_movements (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cash_registers_tenant
  ON public.cash_registers (tenant_id, opened_at DESC);
CREATE INDEX IF NOT EXISTS idx_cash_session_movements_tenant
  ON public.cash_session_movements (tenant_id);
CREATE INDEX IF NOT EXISTS idx_categories_tenant
  ON public.categories (tenant_id);
CREATE INDEX IF NOT EXISTS idx_subcategories_tenant
  ON public.subcategories (tenant_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_tenant
  ON public.sale_items (tenant_id);
CREATE INDEX IF NOT EXISTS idx_sale_payments_tenant
  ON public.sale_payments (tenant_id);
CREATE INDEX IF NOT EXISTS idx_sale_item_components_tenant
  ON public.sale_item_components (tenant_id);
