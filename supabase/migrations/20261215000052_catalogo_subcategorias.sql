-- Catálogo: filtro por subcategoria
ALTER TABLE public.catalog_settings
  ADD COLUMN IF NOT EXISTS show_subcategory_filter boolean NOT NULL DEFAULT true;
