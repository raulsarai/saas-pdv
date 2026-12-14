-- Baixa de perdas no estoque

CREATE TABLE IF NOT EXISTS public.stock_losses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  sku text,
  variant_label text,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_cost numeric(12,2) NOT NULL CHECK (unit_cost >= 0),
  total_cost numeric(12,2) NOT NULL CHECK (total_cost >= 0),
  reason text NOT NULL CHECK (reason IN ('quebra', 'validade', 'avaria', 'extravio', 'defeito', 'outro')),
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_email text,
  created_by_role text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_losses_tenant_created
  ON public.stock_losses(tenant_id, created_at DESC);

ALTER TABLE public.stock_losses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS stock_losses_select ON public.stock_losses;
CREATE POLICY stock_losses_select ON public.stock_losses
  FOR SELECT USING (public.is_tenant_admin(tenant_id));

REVOKE ALL ON public.stock_losses FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.stock_losses FROM authenticated;
GRANT SELECT ON public.stock_losses TO authenticated;

CREATE OR REPLACE FUNCTION public.register_stock_loss(
  p_tenant_id uuid,
  p_variant_id uuid,
  p_quantity integer,
  p_reason text,
  p_notes text DEFAULT NULL,
  p_label text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role public.member_role;
  v_liberado boolean;
  v_variant record;
  v_email text;
  v_total numeric(12,2);
  v_id uuid;
BEGIN
  SELECT role INTO v_role
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = auth.uid();

  IF v_role IS NULL OR v_role = 'cashier' THEN
    RAISE EXCEPTION 'Permissão negada';
  END IF;

  IF v_role = 'manager' THEN
    SELECT COALESCE((app_config->'comercial'->>'gerentePodeBaixarPerdas')::boolean, true)
    INTO v_liberado
    FROM public.store_settings
    WHERE tenant_id = p_tenant_id;

    IF NOT COALESCE(v_liberado, true) THEN
      RAISE EXCEPTION 'Permissão negada';
    END IF;
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity > 1000000 THEN
    RAISE EXCEPTION 'Informe uma quantidade válida';
  END IF;

  IF p_reason IS NULL OR p_reason NOT IN ('quebra', 'validade', 'avaria', 'extravio', 'defeito', 'outro') THEN
    RAISE EXCEPTION 'Motivo da perda inválido';
  END IF;

  IF p_reason = 'outro' AND length(trim(COALESCE(p_notes, ''))) < 3 THEN
    RAISE EXCEPTION 'Descreva o motivo da perda';
  END IF;

  SELECT pv.id, pv.product_id, pv.sku, pv.stock_quantity, pv.unit_cost, p.name AS product_name
  INTO v_variant
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id
  WHERE pv.id = p_variant_id
    AND pv.tenant_id = p_tenant_id
  FOR UPDATE OF pv;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Variação não encontrada';
  END IF;

  IF v_variant.stock_quantity < p_quantity THEN
    RAISE EXCEPTION 'Estoque insuficiente. Disponível: %', v_variant.stock_quantity;
  END IF;

  v_total := ROUND(p_quantity * v_variant.unit_cost, 2);

  UPDATE public.product_variants
  SET stock_quantity = stock_quantity - p_quantity
  WHERE id = v_variant.id;

  SELECT email::text INTO v_email FROM auth.users WHERE id = auth.uid();

  INSERT INTO public.stock_losses (
    tenant_id, variant_id, product_id, product_name, sku, variant_label,
    quantity, unit_cost, total_cost, reason, notes,
    created_by, created_by_email, created_by_role
  ) VALUES (
    p_tenant_id, v_variant.id, v_variant.product_id, v_variant.product_name, v_variant.sku,
    NULLIF(left(trim(COALESCE(p_label, '')), 160), ''),
    p_quantity, v_variant.unit_cost, v_total, p_reason,
    NULLIF(left(trim(COALESCE(p_notes, '')), 300), ''),
    auth.uid(), v_email, v_role::text
  )
  RETURNING id INTO v_id;

  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  VALUES (
    p_tenant_id, auth.uid(), 'stock.loss', 'product_variant', v_variant.id,
    jsonb_build_object(
      'loss_id', v_id,
      'product', v_variant.product_name,
      'sku', v_variant.sku,
      'quantity', p_quantity,
      'reason', p_reason,
      'notes', NULLIF(left(trim(COALESCE(p_notes, '')), 300), ''),
      'unit_cost', v_variant.unit_cost,
      'total_cost', v_total,
      'from', v_variant.stock_quantity,
      'to', v_variant.stock_quantity - p_quantity
    )
  );

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.register_stock_loss(uuid, uuid, integer, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_stock_loss(uuid, uuid, integer, text, text, text) TO authenticated;
