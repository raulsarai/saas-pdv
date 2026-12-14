-- WhatsApp via Evolution API: lembretes, lista de espera e inativos

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS whatsapp_opt_in boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS whatsapp_opt_out_at timestamptz;

ALTER TABLE public.waitlist
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'offered', 'booked', 'expired', 'canceled')),
  ADD COLUMN IF NOT EXISTS offered_appointment_id uuid,
  ADD COLUMN IF NOT EXISTS offer_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS responded_at timestamptz;

CREATE TABLE IF NOT EXISTS public.whatsapp_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  base_url text NOT NULL DEFAULT '',
  instance text NOT NULL DEFAULT '',
  api_key_id uuid,
  enabled boolean NOT NULL DEFAULT false,
  reminders_enabled boolean NOT NULL DEFAULT true,
  waitlist_enabled boolean NOT NULL DEFAULT true,
  inactive_days integer NOT NULL DEFAULT 60
    CHECK (inactive_days IN (30, 60, 90)),
  daily_limit integer NOT NULL DEFAULT 200
    CHECK (daily_limit BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS whatsapp_select ON public.whatsapp_settings;
CREATE POLICY whatsapp_select ON public.whatsapp_settings
  FOR SELECT USING (public.is_tenant_admin(tenant_id));

REVOKE ALL ON public.whatsapp_settings FROM anon, authenticated;
GRANT SELECT ON public.whatsapp_settings TO authenticated;

-- Novos tipos na fila de avisos
ALTER TABLE public.notification_outbox
  DROP CONSTRAINT IF EXISTS notification_outbox_kind_check;

ALTER TABLE public.notification_outbox
  ADD CONSTRAINT notification_outbox_kind_check
  CHECK (kind IN ('confirmation', 'reminder', 'canceled', 'rescheduled', 'waitlist', 'inactive'));

CREATE OR REPLACE FUNCTION public.save_whatsapp_settings(
  p_tenant_id uuid,
  p_base_url text,
  p_instance text,
  p_api_key text,
  p_enabled boolean,
  p_reminders boolean,
  p_waitlist boolean,
  p_inactive_days integer,
  p_daily_limit integer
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
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role IN ('owner', 'manager')
  ) THEN
    RAISE EXCEPTION 'Permissão negada.';
  END IF;

  IF p_inactive_days NOT IN (30, 60, 90) THEN
    RAISE EXCEPTION 'Janela de inativos deve ser 30, 60 ou 90 dias.';
  END IF;

  SELECT id, api_key_id INTO v_id, v_secret
  FROM public.whatsapp_settings WHERE tenant_id = p_tenant_id;

  IF v_id IS NULL THEN
    INSERT INTO public.whatsapp_settings (tenant_id) VALUES (p_tenant_id)
    RETURNING id INTO v_id;
  END IF;

  IF p_api_key IS NOT NULL AND p_api_key <> '' THEN
    v_nome := 'whatsapp:' || v_id::text;

    IF v_secret IS NULL THEN
      v_secret := vault.create_secret(p_api_key, v_nome, 'API key da Evolution');
    ELSE
      PERFORM vault.update_secret(v_secret, p_api_key, v_nome, 'API key da Evolution');
    END IF;
  END IF;

  UPDATE public.whatsapp_settings
  SET base_url = p_base_url,
      instance = p_instance,
      api_key_id = COALESCE(v_secret, api_key_id),
      enabled = p_enabled,
      reminders_enabled = p_reminders,
      waitlist_enabled = p_waitlist,
      inactive_days = p_inactive_days,
      daily_limit = p_daily_limit,
      updated_at = now()
  WHERE id = v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_whatsapp_settings()
RETURNS TABLE (
  id uuid, tenant_id uuid, base_url text, instance text, enabled boolean,
  reminders_enabled boolean, waitlist_enabled boolean, inactive_days integer,
  daily_limit integer, has_key boolean
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT w.id, w.tenant_id, w.base_url, w.instance, w.enabled,
         w.reminders_enabled, w.waitlist_enabled, w.inactive_days,
         w.daily_limit, w.api_key_id IS NOT NULL
  FROM public.whatsapp_settings w
  JOIN public.tenant_members tm ON tm.tenant_id = w.tenant_id AND tm.user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_whatsapp_secret(p_tenant_id uuid)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.decrypted_secret
  FROM public.whatsapp_settings w
  JOIN vault.decrypted_secrets s ON s.id = w.api_key_id
  WHERE w.tenant_id = p_tenant_id;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total integer := 0;
BEGIN
  INSERT INTO public.notification_outbox
    (tenant_id, appointment_id, channel, kind, destination, subject, body, scheduled_for)
  SELECT
    a.tenant_id, a.id, 'whatsapp', 'reminder', a.customer_phone, '',
    'Olá, ' || split_part(a.customer_name, ' ', 1) || '! Lembrete do seu horário em ' ||
      to_char(a.starts_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM') || ' às ' ||
      to_char(a.starts_at AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI') ||
      '. Se precisar remarcar, responda esta mensagem.',
    a.starts_at - interval '24 hours'
  FROM public.appointments a
  JOIN public.whatsapp_settings w ON w.tenant_id = a.tenant_id
  WHERE w.enabled AND w.reminders_enabled
    AND a.status = 'confirmed'
    AND a.customer_phone <> ''
    AND a.starts_at BETWEEN now() + interval '20 hours' AND now() + interval '28 hours'
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS v_total = ROW_COUNT;
  RETURN v_total;
END;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_waitlist_offers()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total integer := 0;
BEGIN
  WITH liberados AS (
    SELECT a.id, a.tenant_id, a.professional_id, a.starts_at
    FROM public.appointments a
    JOIN public.whatsapp_settings w ON w.tenant_id = a.tenant_id
    WHERE w.enabled AND w.waitlist_enabled
      AND a.status = 'canceled'
      AND a.canceled_at >= now() - interval '2 hours'
  ),
  escolhido AS (
    SELECT DISTINCT ON (l.id)
      l.id AS appointment_id, l.tenant_id, l.starts_at, wt.id AS waitlist_id, wt.customer_name, wt.customer_phone
    FROM liberados l
    JOIN public.waitlist wt
      ON wt.tenant_id = l.tenant_id
     AND wt.status = 'waiting'
     AND wt.notified_at IS NULL
     AND (wt.professional_id IS NULL OR wt.professional_id = l.professional_id)
     AND l.starts_at::date BETWEEN wt.desired_from AND wt.desired_to
    ORDER BY l.id, wt.created_at
  )
  INSERT INTO public.notification_outbox
    (tenant_id, appointment_id, channel, kind, destination, subject, body, scheduled_for)
  SELECT
    e.tenant_id, e.appointment_id, 'whatsapp', 'waitlist', e.customer_phone, '',
    'Olá, ' || split_part(e.customer_name, ' ', 1) || '! Abriu uma vaga em ' ||
      to_char(e.starts_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM') || ' às ' ||
      to_char(e.starts_at AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI') ||
      '. Podemos confirmar para você? Responda SIM para garantir.',
    now()
  FROM escolhido e
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS v_total = ROW_COUNT;

  UPDATE public.waitlist wt
  SET status = 'offered', notified_at = now(), offer_expires_at = now() + interval '2 hours'
  WHERE wt.status = 'waiting'
    AND wt.notified_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.notification_outbox o
      WHERE o.kind = 'waitlist' AND o.destination = wt.customer_phone
        AND o.tenant_id = wt.tenant_id
    );

  RETURN v_total;
END;
$$;

CREATE OR REPLACE FUNCTION public.inactive_customers(p_tenant_id uuid, p_days integer DEFAULT 60)
RETURNS TABLE (
  customer_id uuid, nome text, telefone text, ultima_visita timestamptz, dias integer, opt_in boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH ultimas AS (
    SELECT a.customer_id, MAX(a.starts_at) AS ultima
    FROM public.appointments a
    WHERE a.tenant_id = p_tenant_id
      AND a.status = 'completed'
      AND a.customer_id IS NOT NULL
    GROUP BY a.customer_id
  )
  SELECT c.id, c.name, COALESCE(c.phone, ''), u.ultima,
         EXTRACT(DAY FROM now() - u.ultima)::integer, c.whatsapp_opt_in
  FROM public.customers c
  JOIN ultimas u ON u.customer_id = c.id
  WHERE c.tenant_id = p_tenant_id
    AND c.active
    AND u.ultima <= now() - (GREATEST(p_days, 1) || ' days')::interval
  ORDER BY u.ultima;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_custom_message(
  p_tenant_id uuid,
  p_customer_id uuid,
  p_body text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_outbox uuid;
  v_phone text;
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada.';
  END IF;

  SELECT phone INTO v_phone FROM public.customers
  WHERE id = p_customer_id AND tenant_id = p_tenant_id AND whatsapp_opt_in;

  IF v_phone IS NULL OR v_phone = '' THEN
    RAISE EXCEPTION 'Cliente sem telefone ou sem opt-in.';
  END IF;

  INSERT INTO public.notification_outbox
    (tenant_id, appointment_id, channel, kind, destination, subject, body, scheduled_for)
  VALUES
    (p_tenant_id, NULL, 'whatsapp', 'inactive', v_phone, '', p_body, now())
  RETURNING id INTO v_outbox;

  RETURN v_outbox;
END;
$$;

REVOKE ALL ON FUNCTION public.save_whatsapp_settings(uuid, text, text, text, boolean, boolean, boolean, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_whatsapp_settings(uuid, text, text, text, boolean, boolean, boolean, integer, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.list_whatsapp_settings() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_whatsapp_settings() TO authenticated;

REVOKE ALL ON FUNCTION public.get_whatsapp_secret(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_secret(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.enqueue_reminders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_reminders() TO service_role;

REVOKE ALL ON FUNCTION public.enqueue_waitlist_offers() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_waitlist_offers() TO service_role;

REVOKE ALL ON FUNCTION public.inactive_customers(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.inactive_customers(uuid, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.enqueue_custom_message(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enqueue_custom_message(uuid, uuid, text) TO authenticated;
