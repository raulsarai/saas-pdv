-- Catálogo público: pausa da loja e texto "Como comprar"
ALTER TABLE public.catalog_settings
  ADD COLUMN IF NOT EXISTS paused boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS paused_message text NOT NULL DEFAULT 'Estamos com o catálogo em pausa no momento. Volte em breve!',
  ADD COLUMN IF NOT EXISTS how_to_buy text NOT NULL DEFAULT '';
