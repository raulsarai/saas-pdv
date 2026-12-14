-- Agenda de serviços, fase 0: fundamentos
-- Segmento e terminologia, regras de agendamento, serviços, profissionais (com ou sem login),
-- horários, bloqueios e dados da unidade. Uma unidade por loja nesta versão.

CREATE TABLE IF NOT EXISTS public.agenda_settings (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  segment text NOT NULL DEFAULT 'beleza'
    CHECK (segment IN ('beleza', 'saude', 'pet', 'automotivo', 'fitness', 'educacao', 'tecnico', 'outro')),
  terms jsonb NOT NULL DEFAULT '{}'::jsonb,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  slot_step_min integer NOT NULL DEFAULT 15 CHECK (slot_step_min IN (5, 10, 15, 20, 30, 60)),
  min_notice_hours integer NOT NULL DEFAULT 2 CHECK (min_notice_hours BETWEEN 0 AND 720),
  max_days_ahead integer NOT NULL DEFAULT 60 CHECK (max_days_ahead BETWEEN 1 AND 365),
  cancel_window_hours integer NOT NULL DEFAULT 12 CHECK (cancel_window_hours BETWEEN 0 AND 720),
  auto_confirm boolean NOT NULL DEFAULT true,
  deposit_method text NOT NULL DEFAULT 'none' CHECK (deposit_method IN ('none', 'pix', 'card')),
  reminder_whatsapp boolean NOT NULL DEFAULT true,
  reminder_email boolean NOT NULL DEFAULT true,
  reminder_hours integer[] NOT NULL DEFAULT '{24,2}',
  address text NOT NULL DEFAULT '',
  address_place_id text,
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  phone text NOT NULL DEFAULT '',
  public_enabled boolean NOT NULL DEFAULT false,
  public_slug text CHECK (public_slug IS NULL OR public_slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  welcome_text text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_agenda_public_slug
  ON public.agenda_settings (lower(public_slug)) WHERE public_slug IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.service_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, tenant_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_service_categories_name
  ON public.service_categories (tenant_id, lower(btrim(name)));

CREATE TABLE IF NOT EXISTS public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  category_id uuid,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '',
  duration_min integer NOT NULL CHECK (duration_min BETWEEN 5 AND 720),
  buffer_before_min integer NOT NULL DEFAULT 0 CHECK (buffer_before_min BETWEEN 0 AND 240),
  buffer_after_min integer NOT NULL DEFAULT 0 CHECK (buffer_after_min BETWEEN 0 AND 240),
  price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  cost numeric(12, 2) NOT NULL DEFAULT 0 CHECK (cost >= 0),
  deposit_type text NOT NULL DEFAULT 'none' CHECK (deposit_type IN ('none', 'percent', 'fixed')),
  deposit_value numeric(12, 2) NOT NULL DEFAULT 0 CHECK (deposit_value >= 0),
  modality text NOT NULL DEFAULT 'unit' CHECK (modality IN ('unit', 'home', 'online')),
  online_bookable boolean NOT NULL DEFAULT true,
  color text NOT NULL DEFAULT '#9333ea',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, tenant_id),
  FOREIGN KEY (category_id, tenant_id) REFERENCES public.service_categories (id, tenant_id)
);

CREATE INDEX IF NOT EXISTS idx_services_tenant ON public.services (tenant_id, active);

CREATE TABLE IF NOT EXISTS public.professionals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  member_user_id uuid,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  role_title text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '',
  photo_url text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT '#9333ea',
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  accepts_online boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, tenant_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_professionals_member
  ON public.professionals (tenant_id, member_user_id) WHERE member_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.professional_services (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL,
  service_id uuid NOT NULL,
  price_override numeric(12, 2) CHECK (price_override IS NULL OR price_override >= 0),
  duration_override integer CHECK (duration_override IS NULL OR duration_override BETWEEN 5 AND 720),
  PRIMARY KEY (professional_id, service_id),
  FOREIGN KEY (professional_id, tenant_id) REFERENCES public.professionals (id, tenant_id) ON DELETE CASCADE,
  FOREIGN KEY (service_id, tenant_id) REFERENCES public.services (id, tenant_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.professional_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  CHECK (end_time > start_time),
  FOREIGN KEY (professional_id, tenant_id) REFERENCES public.professionals (id, tenant_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_professional_hours_prof ON public.professional_hours (professional_id, weekday);

CREATE TABLE IF NOT EXISTS public.time_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  professional_id uuid,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  FOREIGN KEY (professional_id, tenant_id) REFERENCES public.professionals (id, tenant_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_time_blocks_tenant ON public.time_blocks (tenant_id, starts_at);

-- RLS: todos da loja leem; somente proprietário e gerente escrevem
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'agenda_settings', 'service_categories', 'services', 'professionals',
    'professional_services', 'professional_hours', 'time_blocks'
  ]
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
      'CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (public.is_tenant_admin(tenant_id))',
      t || '_insert', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE USING (public.is_tenant_admin(tenant_id)) WITH CHECK (public.is_tenant_admin(tenant_id))',
      t || '_update', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE USING (public.is_tenant_admin(tenant_id))',
      t || '_delete', t);

    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  END LOOP;
END $$;
