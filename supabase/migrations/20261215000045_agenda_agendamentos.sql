-- Agenda de serviços, fase 1: agendamentos, itens, histórico de status e lista de espera
-- Uma unidade por loja. Fuso fixo em America/Sao_Paulo nesta versão.

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_id uuid,
  customer_name text NOT NULL CHECK (length(btrim(customer_name)) BETWEEN 2 AND 120),
  customer_phone text NOT NULL DEFAULT '',
  professional_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('pending', 'confirmed', 'checked_in', 'in_service', 'completed', 'canceled', 'no_show')),
  origin text NOT NULL DEFAULT 'internal' CHECK (origin IN ('internal', 'public', 'google')),
  notes text NOT NULL DEFAULT '',
  total numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  deposit_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (deposit_amount >= 0),
  deposit_method text NOT NULL DEFAULT 'none' CHECK (deposit_method IN ('none', 'pix', 'card')),
  canceled_reason text,
  canceled_at timestamptz,
  completed_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  FOREIGN KEY (professional_id, tenant_id) REFERENCES public.professionals (id, tenant_id)
);

CREATE INDEX IF NOT EXISTS idx_appointments_tenant_start
  ON public.appointments (tenant_id, starts_at);

CREATE INDEX IF NOT EXISTS idx_appointments_professional_start
  ON public.appointments (professional_id, starts_at);

-- Impede dois atendimentos ativos no mesmo horário do mesmo profissional,
-- mesmo com dois cliques simultâneos.
ALTER TABLE public.appointments
  DROP CONSTRAINT IF EXISTS appointments_sem_sobreposicao;

ALTER TABLE public.appointments
  ADD CONSTRAINT appointments_sem_sobreposicao
  EXCLUDE USING gist (
    professional_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  )
  WHERE (status IN ('pending', 'confirmed', 'checked_in', 'in_service'));

CREATE TABLE IF NOT EXISTS public.appointment_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  service_id uuid NOT NULL,
  professional_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  duration_min integer NOT NULL CHECK (duration_min BETWEEN 5 AND 720),
  price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  line_no integer NOT NULL DEFAULT 1,
  CHECK (ends_at > starts_at),
  FOREIGN KEY (service_id, tenant_id) REFERENCES public.services (id, tenant_id),
  FOREIGN KEY (professional_id, tenant_id) REFERENCES public.professionals (id, tenant_id)
);

CREATE INDEX IF NOT EXISTS idx_appointment_items_appointment
  ON public.appointment_items (appointment_id);

CREATE TABLE IF NOT EXISTS public.appointment_status_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  reason text NOT NULL DEFAULT '',
  changed_by uuid,
  changed_by_email text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_appointment_status_log_appointment
  ON public.appointment_status_log (appointment_id, created_at);

CREATE TABLE IF NOT EXISTS public.waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_name text NOT NULL CHECK (length(btrim(customer_name)) BETWEEN 2 AND 120),
  customer_phone text NOT NULL DEFAULT '',
  service_id uuid,
  professional_id uuid,
  desired_from date NOT NULL DEFAULT current_date,
  desired_to date NOT NULL DEFAULT current_date,
  notes text NOT NULL DEFAULT '',
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (desired_to >= desired_from),
  FOREIGN KEY (service_id, tenant_id) REFERENCES public.services (id, tenant_id),
  FOREIGN KEY (professional_id, tenant_id) REFERENCES public.professionals (id, tenant_id)
);

CREATE INDEX IF NOT EXISTS idx_waitlist_tenant ON public.waitlist (tenant_id, desired_from);

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['appointments', 'appointment_items', 'appointment_status_log', 'waitlist']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_select', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_insert', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_update', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_delete', t);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()))',
      t || '_select', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()))',
      t || '_insert', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()))',
      t || '_update', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE USING (tenant_id IN (SELECT public.user_tenant_ids()))',
      t || '_delete', t);

    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  END LOOP;
END $$;
