-- Auditoria: leitura das ações registradas na loja

CREATE OR REPLACE FUNCTION public.list_audit_logs(
  p_tenant_id uuid,
  p_limit integer DEFAULT 200
)
RETURNS TABLE (
  id uuid,
  action text,
  entity text,
  entity_id uuid,
  payload jsonb,
  created_at timestamptz,
  user_email text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    a.id,
    a.action,
    a.entity,
    a.entity_id,
    a.payload,
    a.created_at,
    u.email::text
  FROM public.audit_logs a
  LEFT JOIN auth.users u ON u.id = a.user_id
  WHERE a.tenant_id = p_tenant_id
    AND EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = p_tenant_id AND tm.user_id = auth.uid()
    )
  ORDER BY a.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 200), 1), 500);
$$;

REVOKE ALL ON FUNCTION public.list_audit_logs(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_audit_logs(uuid, integer) TO authenticated;
