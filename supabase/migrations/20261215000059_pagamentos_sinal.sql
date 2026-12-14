-- Sinal na reserva + gateways de pagamento por loja

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS deposit_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deposit_pct numeric(5,2) NOT NULL DEFAULT 30
    CHECK (deposit_pct >= 0 AND deposit_pct <= 100),
  ADD COLUMN IF NOT EXISTS deposit_min_amount numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deposit_hold_minutes integer NOT NULL DEFAULT 30;

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS deposit_required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deposit_status text NOT NULL DEFAULT 'none'
    CHECK (deposit_status IN ('none', 'pending', 'paid', 'expired', 'refunded')),
  ADD COLUMN IF NOT EXISTS deposit_amount numeric(12,2) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.payment_gateway_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('mercado_pago', 'stripe', 'asaas', 'pagseguro', 'manual')),
  label text NOT NULL DEFAULT 'Principal',
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  enabled boolean NOT NULL DEFAULT false,
  deposit_pct numeric(5,2) CHECK (deposit_pct IS NULL OR (deposit_pct >= 0 AND deposit_pct <= 100)),
  credentials_id uuid,
  last_check_at timestamptz,
  last_check_ok boolean,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_gateway_por_loja
  ON public.payment_gateway_settings (tenant_id, provider, label);

CREATE TABLE IF NOT EXISTS public.appointment_deposits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  gateway_id uuid REFERENCES public.payment_gateway_settings(id) ON DELETE SET NULL,
  provider text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'expired', 'refunded', 'failed')),
  external_id text,
  qr_code text,
  qr_code_base64 text,
  ticket_url text,
  expires_at timestamptz,
  paid_at timestamptz,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_deposits_agendamento
  ON public.appointment_deposits (appointment_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_deposit_externo
  ON public.appointment_deposits (provider, external_id)
  WHERE external_id IS NOT NULL;

ALTER TABLE public.payment_gateway_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_deposits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gateway_select ON public.payment_gateway_settings;
CREATE POLICY gateway_select ON public.payment_gateway_settings
  FOR SELECT USING (public.is_tenant_admin(tenant_id));

DROP POLICY IF EXISTS deposit_select ON public.appointment_deposits;
CREATE POLICY deposit_select ON public.appointment_deposits
  FOR SELECT USING (public.is_tenant_admin(tenant_id));

REVOKE ALL ON public.payment_gateway_settings FROM anon, authenticated;
GRANT SELECT ON public.payment_gateway_settings TO authenticated;
GRANT SELECT ON public.appointment_deposits TO authenticated;

CREATE OR REPLACE FUNCTION public.list_payment_gateways()
RETURNS TABLE (
  id uuid, tenant_id uuid, provider text, label text, environment text,
  enabled boolean, deposit_pct numeric, has_credentials boolean,
  last_check_at timestamptz, last_check_ok boolean
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT g.id, g.tenant_id, g.provider, g.label, g.environment,
         g.enabled, g.deposit_pct, g.credentials_id IS NOT NULL,
         g.last_check_at, g.last_check_ok
  FROM public.payment_gateway_settings g
  JOIN public.tenant_members tm
    ON tm.tenant_id = g.tenant_id AND tm.user_id = auth.uid()
  ORDER BY g.created_at;
$$;

CREATE OR REPLACE FUNCTION public.save_payment_gateway(
  p_tenant_id uuid,
  p_provider text,
  p_label text,
  p_environment text,
  p_enabled boolean,
  p_deposit_pct numeric,
  p_credentials jsonb DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_secret uuid;
  v_nome text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Permissão negada: apenas o proprietário configura gateways.';
  END IF;

  IF p_provider NOT IN ('mercado_pago', 'stripe', 'asaas', 'pagseguro', 'manual') THEN
    RAISE EXCEPTION 'Provedor não suportado.';
  END IF;

  SELECT id, credentials_id INTO v_id, v_secret
  FROM public.payment_gateway_settings
  WHERE tenant_id = p_tenant_id AND provider = p_provider AND label = p_label;

  IF v_id IS NULL THEN
    INSERT INTO public.payment_gateway_settings
      (tenant_id, provider, label, environment, enabled, deposit_pct)
    VALUES
      (p_tenant_id, p_provider, p_label, p_environment, p_enabled, p_deposit_pct)
    RETURNING id INTO v_id;
  END IF;

  IF p_credentials IS NOT NULL AND p_credentials <> '{}'::jsonb THEN
    v_nome := 'gateway:' || p_provider || ':' || v_id::text;

    IF v_secret IS NULL THEN
      v_secret := vault.create_secret(p_credentials::text, v_nome, 'Credenciais do gateway');
    ELSE
      PERFORM vault.update_secret(v_secret, p_credentials::text, v_nome, 'Credenciais do gateway');
    END IF;
  END IF;

  UPDATE public.payment_gateway_settings
  SET environment = p_environment,
      enabled = p_enabled,
      deposit_pct = p_deposit_pct,
      credentials_id = COALESCE(v_secret, credentials_id),
      updated_at = now()
  WHERE id = v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_payment_gateway_secret(p_gateway_id uuid)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.decrypted_secret
  FROM public.payment_gateway_settings g
  JOIN vault.decrypted_secrets s ON s.id = g.credentials_id
  WHERE g.id = p_gateway_id;
$$;

CREATE OR REPLACE FUNCTION public.confirm_deposit(
  p_deposit_id uuid,
  p_external_id text,
  p_paid_amount numeric
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_dep record;
  v_status text;
BEGIN
  SELECT * INTO v_dep FROM public.appointment_deposits
  WHERE id = p_deposit_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cobrança não encontrada.';
  END IF;

  IF v_dep.status = 'paid' THEN
    RETURN;
  END IF;

  IF p_paid_amount + 0.01 < v_dep.amount THEN
    RAISE EXCEPTION 'Valor pago menor que o sinal.';
  END IF;

  UPDATE public.appointment_deposits
  SET status = 'paid',
      paid_at = now(),
      external_id = COALESCE(external_id, p_external_id),
      raw = raw || jsonb_build_object('paid_amount', p_paid_amount)
  WHERE id = p_deposit_id;

  SELECT status INTO v_status FROM public.appointments WHERE id = v_dep.appointment_id;

  UPDATE public.appointments
  SET deposit_status = 'paid',
      status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END,
      updated_at = now()
  WHERE id = v_dep.appointment_id;

  IF v_status = 'pending' THEN
    INSERT INTO public.appointment_status_log
      (tenant_id, appointment_id, from_status, to_status, reason, changed_by)
    VALUES
      (v_dep.tenant_id, v_dep.appointment_id, 'pending', 'confirmed', 'Sinal confirmado', auth.uid());
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.list_payment_gateways() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_payment_gateways() TO authenticated;

REVOKE ALL ON FUNCTION public.save_payment_gateway(uuid, text, text, text, boolean, numeric, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_payment_gateway(uuid, text, text, text, boolean, numeric, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.get_payment_gateway_secret(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_payment_gateway_secret(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.confirm_deposit(uuid, text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_deposit(uuid, text, numeric) TO service_role;
