-- Impressão térmica: registro idempotente de cupons impressos

CREATE TABLE IF NOT EXISTS public.sale_prints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  largura integer NOT NULL CHECK (largura IN (58, 80)),
  tipo text NOT NULL DEFAULT 'original' CHECK (tipo IN ('original', 'reimpressao')),
  idempotency_key text NOT NULL,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_sale_prints_idempotencia UNIQUE (tenant_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_sale_prints_sale
  ON public.sale_prints (sale_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sale_prints_tenant
  ON public.sale_prints (tenant_id, created_at DESC);

ALTER TABLE public.sale_prints ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sale_prints_select ON public.sale_prints;

CREATE POLICY sale_prints_select ON public.sale_prints
  FOR SELECT USING (public.is_tenant_admin(tenant_id));

CREATE OR REPLACE FUNCTION public.registrar_impressao(
  p_sale_id uuid,
  p_largura integer,
  p_tipo text,
  p_idempotency_key text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid;
  v_id uuid;
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) = 0 THEN
    RAISE EXCEPTION 'Chave de idempotência obrigatória';
  END IF;

  IF p_largura NOT IN (58, 80) THEN
    RAISE EXCEPTION 'Largura inválida: use 58 ou 80 mm';
  END IF;

  IF p_tipo NOT IN ('original', 'reimpressao') THEN
    RAISE EXCEPTION 'Tipo inválido: use original ou reimpressao';
  END IF;

  SELECT tenant_id INTO v_tenant
  FROM public.sales
  WHERE id = p_sale_id;

  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Venda não encontrada';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = v_tenant AND user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Acesso negado à venda informada';
  END IF;

  INSERT INTO public.sale_prints (
    tenant_id, sale_id, largura, tipo, idempotency_key, created_by
  ) VALUES (
    v_tenant, p_sale_id, p_largura, p_tipo, p_idempotency_key, auth.uid()
  )
  ON CONFLICT (tenant_id, idempotency_key) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT id INTO v_id
    FROM public.sale_prints
    WHERE tenant_id = v_tenant AND idempotency_key = p_idempotency_key;
  END IF;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_impressao(uuid, integer, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_impressao(uuid, integer, text, text) TO authenticated;
