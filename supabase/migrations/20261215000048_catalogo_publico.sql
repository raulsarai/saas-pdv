-- Catálogo público online: configuração por loja
CREATE TABLE IF NOT EXISTS public.catalog_settings (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  public_slug text,
  title text NOT NULL DEFAULT '',
  subtitle text NOT NULL DEFAULT '',
  footer_text text NOT NULL DEFAULT '',
  layout text NOT NULL DEFAULT 'grid' CHECK (layout IN ('grid', 'list')),
  columns integer NOT NULL DEFAULT 3 CHECK (columns BETWEEN 2 AND 4),
  primary_color text NOT NULL DEFAULT '#9333ea' CHECK (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color text NOT NULL DEFAULT '#c026d3' CHECK (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  show_logo boolean NOT NULL DEFAULT true,
  show_search boolean NOT NULL DEFAULT true,
  show_category_filter boolean NOT NULL DEFAULT true,
  show_images boolean NOT NULL DEFAULT true,
  show_prices boolean NOT NULL DEFAULT true,
  price_mode text NOT NULL DEFAULT 'retail' CHECK (price_mode IN ('retail', 'wholesale')),
  show_variants boolean NOT NULL DEFAULT true,
  stock_display text NOT NULL DEFAULT 'status' CHECK (stock_display IN ('hidden', 'status', 'quantity')),
  show_inactive boolean NOT NULL DEFAULT false,
  show_out_of_stock boolean NOT NULL DEFAULT false,
  sort_by text NOT NULL DEFAULT 'name' CHECK (sort_by IN ('name', 'price_asc', 'price_desc', 'newest')),
  whatsapp_enabled boolean NOT NULL DEFAULT false,
  whatsapp text NOT NULL DEFAULT '',
  whatsapp_message text NOT NULL DEFAULT 'Olá! Tenho interesse neste produto:',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_catalog_slug CHECK (public_slug IS NULL OR public_slug ~ '^[a-z0-9][a-z0-9-]{2,39}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_catalog_public_slug
  ON public.catalog_settings (lower(public_slug))
  WHERE public_slug IS NOT NULL;

DROP TRIGGER IF EXISTS trg_catalog_settings_updated_at ON public.catalog_settings;
CREATE TRIGGER trg_catalog_settings_updated_at
  BEFORE UPDATE ON public.catalog_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.catalog_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_settings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS catalog_settings_select ON public.catalog_settings;
DROP POLICY IF EXISTS catalog_settings_write ON public.catalog_settings;

CREATE POLICY catalog_settings_select ON public.catalog_settings
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

CREATE POLICY catalog_settings_write ON public.catalog_settings
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

REVOKE ALL ON public.catalog_settings FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.catalog_settings TO authenticated;
