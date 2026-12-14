-- Pedidos feitos pelo catálogo público
ALTER TABLE public.catalog_settings
  ADD COLUMN IF NOT EXISTS orders_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS next_order_number bigint NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS public.catalog_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_number bigint NOT NULL,
  public_token text NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', ''),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'ready', 'billed', 'canceled')),
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  notes text NOT NULL DEFAULT '',
  fulfillment text NOT NULL DEFAULT 'pickup' CHECK (fulfillment IN ('pickup', 'delivery')),
  modality text NOT NULL DEFAULT 'varejo' CHECK (modality IN ('varejo', 'atacado')),
  total numeric(12,2) NOT NULL DEFAULT 0,
  sale_id uuid REFERENCES public.sales(id) ON DELETE SET NULL,
  canceled_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  billed_at timestamptz,
  canceled_at timestamptz,
  UNIQUE (tenant_id, order_number)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_catalog_orders_sale
  ON public.catalog_orders (sale_id) WHERE sale_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_catalog_orders_status
  ON public.catalog_orders (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.catalog_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.catalog_orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  variation_label text NOT NULL DEFAULT '',
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL,
  line_no integer NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_catalog_order_items_order
  ON public.catalog_order_items (order_id);

DROP TRIGGER IF EXISTS trg_catalog_orders_updated_at ON public.catalog_orders;
CREATE TRIGGER trg_catalog_orders_updated_at
  BEFORE UPDATE ON public.catalog_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.catalog_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_orders FORCE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_order_items FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS catalog_orders_select ON public.catalog_orders;
DROP POLICY IF EXISTS catalog_orders_update ON public.catalog_orders;
DROP POLICY IF EXISTS catalog_order_items_select ON public.catalog_order_items;

CREATE POLICY catalog_orders_select ON public.catalog_orders
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

CREATE POLICY catalog_orders_update ON public.catalog_orders
  FOR UPDATE USING (tenant_id IN (SELECT public.user_tenant_ids()))
  WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));

CREATE POLICY catalog_order_items_select ON public.catalog_order_items
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));

REVOKE ALL ON public.catalog_orders FROM anon, authenticated;
REVOKE ALL ON public.catalog_order_items FROM anon, authenticated;
GRANT SELECT ON public.catalog_orders TO authenticated;
GRANT UPDATE (status, canceled_reason, canceled_at, billed_at, sale_id) ON public.catalog_orders TO authenticated;
GRANT SELECT ON public.catalog_order_items TO authenticated;

-- Criação do pedido: somente pelo servidor (chave de serviço). Preços e estoque são lidos do banco.
CREATE OR REPLACE FUNCTION public.create_catalog_order(
  p_tenant_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_notes text,
  p_fulfillment text,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_settings record;
  v_number bigint;
  v_order_id uuid;
  v_token text;
  v_total numeric := 0;
  v_item record;
  v_variant record;
  v_price numeric;
  v_line integer := 0;
  v_label text;
  v_modality text;
BEGIN
  SELECT * INTO v_settings
  FROM public.catalog_settings
  WHERE tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND OR NOT v_settings.enabled OR NOT v_settings.orders_enabled THEN
    RAISE EXCEPTION 'Pedidos indisponíveis neste catálogo';
  END IF;

  IF v_settings.paused THEN
    RAISE EXCEPTION 'Catálogo em pausa no momento';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 30 THEN
    RAISE EXCEPTION 'Itens do pedido inválidos';
  END IF;

  v_modality := CASE WHEN v_settings.price_mode = 'wholesale' THEN 'atacado' ELSE 'varejo' END;
  v_number := v_settings.next_order_number;

  UPDATE public.catalog_settings
  SET next_order_number = v_number + 1
  WHERE tenant_id = p_tenant_id;

  INSERT INTO public.catalog_orders (
    tenant_id, order_number, customer_name, customer_phone, notes, fulfillment, modality
  ) VALUES (
    p_tenant_id, v_number, p_customer_name, p_customer_phone, COALESCE(p_notes, ''),
    CASE WHEN p_fulfillment = 'delivery' THEN 'delivery' ELSE 'pickup' END,
    v_modality
  )
  RETURNING id, public_token INTO v_order_id, v_token;

  FOR v_item IN
    SELECT (e ->> 'variant_id')::uuid AS variant_id, SUM((e ->> 'quantity')::integer)::integer AS quantity
    FROM jsonb_array_elements(p_items) e
    GROUP BY 1
  LOOP
    IF v_item.quantity < 1 OR v_item.quantity > 99 THEN
      RAISE EXCEPTION 'Quantidade inválida';
    END IF;

    SELECT pv.id AS variant_id, pv.product_id, pv.attributes, pv.stock_quantity,
           p.name, p.active, p.is_kit, p.retail_price, p.wholesale_price
    INTO v_variant
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = v_item.variant_id
      AND pv.tenant_id = p_tenant_id
      AND p.tenant_id = p_tenant_id;

    IF NOT FOUND OR NOT v_variant.active THEN
      RAISE EXCEPTION 'Produto indisponível';
    END IF;

    IF NOT COALESCE(v_variant.is_kit, false) AND v_variant.stock_quantity < v_item.quantity THEN
      RAISE EXCEPTION 'Estoque insuficiente: %', v_variant.name;
    END IF;

    v_price := CASE WHEN v_modality = 'atacado' THEN v_variant.wholesale_price ELSE v_variant.retail_price END;

    v_label := array_to_string(
      ARRAY(SELECT value FROM jsonb_each_text(COALESCE(v_variant.attributes, '{}'::jsonb)) WHERE value <> ''),
      ' / '
    );

    v_line := v_line + 1;

    INSERT INTO public.catalog_order_items (
      tenant_id, order_id, product_id, variant_id, product_name, variation_label, quantity, unit_price, line_no
    ) VALUES (
      p_tenant_id, v_order_id, v_variant.product_id, v_variant.variant_id, v_variant.name,
      COALESCE(v_label, ''), v_item.quantity, v_price, v_line
    );

    v_total := v_total + v_price * v_item.quantity;
  END LOOP;

  UPDATE public.catalog_orders SET total = v_total WHERE id = v_order_id;

  RETURN jsonb_build_object('id', v_order_id, 'number', v_number, 'token', v_token, 'total', v_total);
END;
$$;

REVOKE ALL ON FUNCTION public.create_catalog_order(uuid, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_catalog_order(uuid, text, text, text, text, jsonb) TO service_role;
