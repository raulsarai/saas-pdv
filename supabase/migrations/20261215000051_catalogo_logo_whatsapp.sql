-- Catálogo: logo própria e conteúdo da mensagem do WhatsApp
ALTER TABLE public.catalog_settings
  ADD COLUMN IF NOT EXISTS logo_mode text NOT NULL DEFAULT 'store'
    CHECK (logo_mode IN ('none', 'store', 'custom')),
  ADD COLUMN IF NOT EXISTS logo_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS whatsapp_include_price boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS whatsapp_include_options boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS whatsapp_include_image boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_include_link boolean NOT NULL DEFAULT true;

UPDATE public.catalog_settings SET logo_mode = 'none' WHERE show_logo = false;
