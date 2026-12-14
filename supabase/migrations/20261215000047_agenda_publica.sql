-- Agenda fase 3: página pública, link de gerenciamento e fila de avisos

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS customer_email text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS public_token text,
  ADD COLUMN IF NOT EXISTS consent_at timestamptz;

UPDATE public.appointments
SET public_token = replace(gen_random_uuid()::text, '-', '')
WHERE public_token IS NULL;

ALTER TABLE public.appointments
  ALTER COLUMN public_token SET DEFAULT replace(gen_random_uuid()::text, '-', ''),
  ALTER COLUMN public_token SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_appointments_public_token
  ON public.appointments (public_token);

CREATE TABLE IF NOT EXISTS public.notification_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  kind text NOT NULL CHECK (kind IN ('confirmation', 'reminder', 'canceled', 'rescheduled')),
  destination text NOT NULL,
  subject text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  attempts integer NOT NULL DEFAULT 0,
  provider_id text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_once
  ON public.notification_outbox (appointment_id, channel, kind, scheduled_for);

CREATE INDEX IF NOT EXISTS idx_notification_due
  ON public.notification_outbox (status, scheduled_for);

ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_select ON public.notification_outbox;

CREATE POLICY notification_select ON public.notification_outbox
  FOR SELECT USING (public.is_tenant_admin(tenant_id));

REVOKE ALL ON public.notification_outbox FROM anon;
GRANT SELECT ON public.notification_outbox TO authenticated;
