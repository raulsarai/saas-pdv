-- Integração Google Agenda por profissional

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS google_event_id text,
  ADD COLUMN IF NOT EXISTS google_synced_at timestamptz;

CREATE TABLE IF NOT EXISTS public.calendar_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES public.professionals(id) ON DELETE CASCADE,
  google_sub text NOT NULL,
  google_email text NOT NULL DEFAULT '',
  calendar_id text NOT NULL DEFAULT 'primary',
  refresh_token_id uuid,
  sync_token text,
  active boolean NOT NULL DEFAULT true,
  last_sync_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_calendar_por_profissional
  ON public.calendar_connections (tenant_id, professional_id);

ALTER TABLE public.calendar_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS calendar_select ON public.calendar_connections;
CREATE POLICY calendar_select ON public.calendar_connections
  FOR SELECT USING (public.is_tenant_admin(tenant_id));

REVOKE ALL ON public.calendar_connections FROM anon, authenticated;
GRANT SELECT ON public.calendar_connections TO authenticated;

CREATE OR REPLACE FUNCTION public.save_calendar_connection(
  p_tenant_id uuid,
  p_professional_id uuid,
  p_google_sub text,
  p_google_email text,
  p_calendar_id text,
  p_refresh_token text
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

  IF NOT EXISTS (
    SELECT 1 FROM public.professionals
    WHERE id = p_professional_id AND tenant_id = p_tenant_id
  ) THEN
    RAISE EXCEPTION 'Profissional não encontrado nesta loja.';
  END IF;

  SELECT id, refresh_token_id INTO v_id, v_secret
  FROM public.calendar_connections
  WHERE tenant_id = p_tenant_id AND professional_id = p_professional_id;

  IF v_id IS NULL THEN
    INSERT INTO public.calendar_connections
      (tenant_id, professional_id, google_sub, google_email, calendar_id)
    VALUES
      (p_tenant_id, p_professional_id, p_google_sub, p_google_email, COALESCE(NULLIF(p_calendar_id, ''), 'primary'))
    RETURNING id INTO v_id;
  END IF;

  IF p_refresh_token IS NOT NULL AND p_refresh_token <> '' THEN
    v_nome := 'google-calendar:' || v_id::text;

    IF v_secret IS NULL THEN
      v_secret := vault.create_secret(p_refresh_token, v_nome, 'Refresh token do Google Agenda');
    ELSE
      PERFORM vault.update_secret(v_secret, p_refresh_token, v_nome, 'Refresh token do Google Agenda');
    END IF;
  END IF;

  UPDATE public.calendar_connections
  SET google_sub = p_google_sub,
      google_email = p_google_email,
      calendar_id = COALESCE(NULLIF(p_calendar_id, ''), calendar_id),
      refresh_token_id = COALESCE(v_secret, refresh_token_id),
      active = true,
      last_error = NULL,
      updated_at = now()
  WHERE id = v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_calendar_connections()
RETURNS TABLE (
  id uuid, tenant_id uuid, professional_id uuid, google_email text,
  calendar_id text, active boolean, last_sync_at timestamptz, last_error text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT c.id, c.tenant_id, c.professional_id, c.google_email,
         c.calendar_id, c.active, c.last_sync_at, c.last_error
  FROM public.calendar_connections c
  JOIN public.tenant_members tm
    ON tm.tenant_id = c.tenant_id AND tm.user_id = auth.uid()
  ORDER BY c.created_at;
$$;

CREATE OR REPLACE FUNCTION public.get_calendar_refresh_token(p_connection_id uuid)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.decrypted_secret
  FROM public.calendar_connections c
  JOIN vault.decrypted_secrets s ON s.id = c.refresh_token_id
  WHERE c.id = p_connection_id;
$$;

CREATE OR REPLACE FUNCTION public.delete_calendar_connection(p_connection_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM public.calendar_connections WHERE id = p_connection_id;

  IF v_tenant IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = v_tenant AND user_id = auth.uid() AND role IN ('owner', 'manager')
  ) THEN
    RAISE EXCEPTION 'Permissão negada.';
  END IF;

  DELETE FROM public.calendar_connections WHERE id = p_connection_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_calendar_connection(uuid, uuid, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_calendar_connection(uuid, uuid, text, text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.list_calendar_connections() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_calendar_connections() TO authenticated;

REVOKE ALL ON FUNCTION public.delete_calendar_connection(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_calendar_connection(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.get_calendar_refresh_token(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_calendar_refresh_token(uuid) TO service_role;
