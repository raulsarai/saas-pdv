-- Auditoria imutável: impede alteração e remoção dos registros

CREATE OR REPLACE FUNCTION public.impedir_alteracao_auditoria()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Os registros de auditoria são imutáveis.';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_imutavel ON public.audit_logs;

CREATE TRIGGER trg_audit_logs_imutavel
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.impedir_alteracao_auditoria();

REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM anon;

COMMENT ON TABLE public.audit_logs IS
  'Trilha de auditoria somente leitura: UPDATE e DELETE bloqueados por trigger.';
