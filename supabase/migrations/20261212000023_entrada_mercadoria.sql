-- Entrada de mercadoria por compra/nota, com custo médio ponderado

CREATE TABLE IF NOT EXISTS public.purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  document text,
  serie text,
  numero text,
  issued_at date NOT NULL DEFAULT current_date,
  freight numeric(12,2) NOT NULL DEFAULT 0,
  discount numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  idempotency_key text NOT NULL,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_purchases_idempotencia UNIQUE (tenant_id, idempotency_key)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_purchases_documento
  ON public.purchases (tenant_id, document)
  WHERE document IS NOT NULL AND document <> '';

CREATE INDEX IF NOT EXISTS idx_purchases_tenant
  ON public.purchases (tenant_id, issued_at DESC);

CREATE TABLE IF NOT EXISTS public.purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  purchase_id uuid NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_cost numeric(12,4) NOT NULL CHECK (unit_cost >= 0),
  previous_cost numeric(12,4) NOT NULL DEFAULT 0,
  new_cost numeric(12,4) NOT NULL DEFAULT 0,
  previous_stock integer NOT NULL DEFAULT 0,
  new_stock integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase
  ON public.purchase_items (purchase_id);
CREATE INDEX IF NOT EXISTS idx_purchase_items_variant
  ON public.purchase_items (variant_id, created_at DESC);

ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS purchases_select ON public.purchases;
CREATE POLICY purchases_select ON public.purchases
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

DROP POLICY IF EXISTS purchase_items_select ON public.purchase_items;
CREATE POLICY purchase_items_select ON public.purchase_items
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

CREATE OR REPLACE FUNCTION public.registrar_compra(
  p_tenant_id uuid,
  p_supplier_id uuid,
  p_document text,
  p_serie text,
  p_numero text,
  p_issued_at date,
  p_freight numeric,
  p_discount numeric,
  p_notes text,
  p_items jsonb,
  p_idempotency_key text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_purchase_id uuid;
  v_existente uuid;
  v_item jsonb;
  v_variant record;
  v_qtd integer;
  v_custo numeric(12,4);
  v_anterior numeric(12,4);
  v_estoque integer;
  v_novo_custo numeric(12,4);
  v_total numeric(12,2) := 0;
BEGIN
  IF NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Permissão negada para registrar compra';
  END IF;

  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) = 0 THEN
    RAISE EXCEPTION 'Chave de idempotência obrigatória';
  END IF;

  SELECT id INTO v_existente
  FROM public.purchases
  WHERE tenant_id = p_tenant_id AND idempotency_key = p_idempotency_key;

  IF v_existente IS NOT NULL THEN
    RETURN v_existente;
  END IF;

  IF p_supplier_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.suppliers
    WHERE id = p_supplier_id AND tenant_id = p_tenant_id
  ) THEN
    RAISE EXCEPTION 'Fornecedor não pertence a esta loja';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Informe ao menos um item na compra';
  END IF;

  INSERT INTO public.purchases (
    tenant_id, supplier_id, document, serie, numero, issued_at,
    freight, discount, notes, idempotency_key, created_by
  ) VALUES (
    p_tenant_id, p_supplier_id, NULLIF(trim(p_document), ''), NULLIF(trim(p_serie), ''),
    NULLIF(trim(p_numero), ''), COALESCE(p_issued_at, current_date),
    COALESCE(p_freight, 0), COALESCE(p_discount, 0), NULLIF(trim(p_notes), ''),
    p_idempotency_key, auth.uid()
  )
  RETURNING id INTO v_purchase_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qtd := (v_item->>'quantidade')::integer;
    v_custo := (v_item->>'custo_unitario')::numeric;

    IF v_qtd IS NULL OR v_qtd <= 0 THEN
      RAISE EXCEPTION 'Quantidade inválida na compra';
    END IF;

    IF v_custo IS NULL OR v_custo < 0 THEN
      RAISE EXCEPTION 'Custo inválido na compra';
    END IF;

    SELECT pv.id, pv.stock_quantity, pv.unit_cost
    INTO v_variant
    FROM public.product_variants pv
    WHERE pv.id = (v_item->>'variant_id')::uuid
      AND pv.tenant_id = p_tenant_id
    FOR UPDATE OF pv;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Variação não encontrada nesta loja';
    END IF;

    v_estoque := v_variant.stock_quantity;
    v_anterior := v_variant.unit_cost;

    v_novo_custo := CASE
      WHEN v_estoque + v_qtd > 0 THEN ROUND(
        ((v_estoque * v_anterior) + (v_qtd * v_custo)) / (v_estoque + v_qtd), 4)
      ELSE v_custo
    END;

    UPDATE public.product_variants
    SET stock_quantity = stock_quantity + v_qtd,
        unit_cost = v_novo_custo
    WHERE id = v_variant.id;

    INSERT INTO public.purchase_items (
      tenant_id, purchase_id, variant_id, quantity, unit_cost,
      previous_cost, new_cost, previous_stock, new_stock
    ) VALUES (
      p_tenant_id, v_purchase_id, v_variant.id, v_qtd, v_custo,
      v_anterior, v_novo_custo, v_estoque, v_estoque + v_qtd
    );

    v_total := v_total + (v_qtd * v_custo);
  END LOOP;

  UPDATE public.purchases
  SET total = v_total + COALESCE(p_freight, 0) - COALESCE(p_discount, 0)
  WHERE id = v_purchase_id;

  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  VALUES (
    p_tenant_id, auth.uid(), 'purchase.create', 'purchase', v_purchase_id,
    jsonb_build_object('total', v_total, 'itens', jsonb_array_length(p_items))
  );

  RETURN v_purchase_id;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_compra(uuid, uuid, text, text, text, date, numeric, numeric, text, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_compra(uuid, uuid, text, text, text, date, numeric, numeric, text, jsonb, text) TO authenticated;
