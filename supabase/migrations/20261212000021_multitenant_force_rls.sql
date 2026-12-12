-- Fase 1b: FORCE RLS apenas nas tabelas com policies de escrita completas.
-- NÃO aplicar em tabelas escritas por funções SECURITY DEFINER sem policy de INSERT
-- (sales, sale_items, sale_payments, sale_item_components, cash_sessions,
--  cash_session_movements, commission_*), pois os lançamentos passariam a ser bloqueados.

ALTER TABLE public.products            FORCE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants     FORCE ROW LEVEL SECURITY;
ALTER TABLE public.categories           FORCE ROW LEVEL SECURITY;
ALTER TABLE public.subcategories        FORCE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers            FORCE ROW LEVEL SECURITY;
ALTER TABLE public.materials            FORCE ROW LEVEL SECURITY;
ALTER TABLE public.customers            FORCE ROW LEVEL SECURITY;
ALTER TABLE public.attributes           FORCE ROW LEVEL SECURITY;
ALTER TABLE public.attribute_options    FORCE ROW LEVEL SECURITY;
ALTER TABLE public.product_suppliers    FORCE ROW LEVEL SECURITY;
ALTER TABLE public.product_materials    FORCE ROW LEVEL SECURITY;
ALTER TABLE public.product_kit_items    FORCE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings       FORCE ROW LEVEL SECURITY;
