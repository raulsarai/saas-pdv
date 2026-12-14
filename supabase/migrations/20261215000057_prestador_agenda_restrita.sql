CREATE OR REPLACE FUNCTION public.restricted_professional_id(p_tenant_id uuid)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_prof_id uuid;
BEGIN
  SELECT role INTO v_role
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id
    AND user_id = auth.uid()
  LIMIT 1;

  IF v_role IS NULL OR v_role IN ('owner', 'manager') THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_prof_id
  FROM public.professionals
  WHERE tenant_id = p_tenant_id
    AND member_user_id = auth.uid()
  LIMIT 1;

  RETURN v_prof_id;
END;
$$;

REVOKE ALL ON FUNCTION public.restricted_professional_id(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.restricted_professional_id(uuid) TO authenticated;

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS appointments_select ON public.appointments;
DROP POLICY IF EXISTS appointments_insert ON public.appointments;
DROP POLICY IF EXISTS appointments_update ON public.appointments;
DROP POLICY IF EXISTS appointments_delete ON public.appointments;

CREATE POLICY appointments_select ON public.appointments
  FOR SELECT USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  );

CREATE POLICY appointments_insert ON public.appointments
  FOR INSERT WITH CHECK (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  );

CREATE POLICY appointments_update ON public.appointments
  FOR UPDATE USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  ) WITH CHECK (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  );

CREATE POLICY appointments_delete ON public.appointments
  FOR DELETE USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  );

ALTER TABLE public.appointment_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_items FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS appointment_items_select ON public.appointment_items;
DROP POLICY IF EXISTS appointment_items_insert ON public.appointment_items;
DROP POLICY IF EXISTS appointment_items_update ON public.appointment_items;
DROP POLICY IF EXISTS appointment_items_delete ON public.appointment_items;

CREATE POLICY appointment_items_select ON public.appointment_items
  FOR SELECT USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  );

CREATE POLICY appointment_items_insert ON public.appointment_items
  FOR INSERT WITH CHECK (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  );

CREATE POLICY appointment_items_update ON public.appointment_items
  FOR UPDATE USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  ) WITH CHECK (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  );

CREATE POLICY appointment_items_delete ON public.appointment_items
  FOR DELETE USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  );

ALTER TABLE public.appointment_status_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_status_log FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS appointment_status_log_select ON public.appointment_status_log;
DROP POLICY IF EXISTS appointment_status_log_insert ON public.appointment_status_log;

CREATE POLICY appointment_status_log_select ON public.appointment_status_log
  FOR SELECT USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.appointments a
        WHERE a.id = appointment_status_log.appointment_id
          AND a.tenant_id = appointment_status_log.tenant_id
          AND a.professional_id = public.restricted_professional_id(appointment_status_log.tenant_id)
      )
    )
  );

CREATE POLICY appointment_status_log_insert ON public.appointment_status_log
  FOR INSERT WITH CHECK (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.appointments a
        WHERE a.id = appointment_status_log.appointment_id
          AND a.tenant_id = appointment_status_log.tenant_id
          AND a.professional_id = public.restricted_professional_id(appointment_status_log.tenant_id)
      )
    )
  );

ALTER TABLE public.waitlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waitlist FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS waitlist_select ON public.waitlist;
DROP POLICY IF EXISTS waitlist_insert ON public.waitlist;
DROP POLICY IF EXISTS waitlist_update ON public.waitlist;
DROP POLICY IF EXISTS waitlist_delete ON public.waitlist;

CREATE POLICY waitlist_select ON public.waitlist
  FOR SELECT USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  );

CREATE POLICY waitlist_insert ON public.waitlist
  FOR INSERT WITH CHECK (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  );

CREATE POLICY waitlist_update ON public.waitlist
  FOR UPDATE USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  ) WITH CHECK (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  );

CREATE POLICY waitlist_delete ON public.waitlist
  FOR DELETE USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.restricted_professional_id(tenant_id) IS NULL
      OR professional_id = public.restricted_professional_id(tenant_id)
    )
  );
