-- Reserva de estoque para pedidos do catálogo
-- O estoque físico (stock_quantity) só baixa na venda. A reserva é calculada: pedidos em aberto e dentro do prazo.
ALTER TABLE public.catalog_settings
  ADD COLUMN IF NOT EXISTS reservation_hours integer NOT NULL DEFAULT 24
  CHECK (reservation_hours BETWEEN 0 AND 720);

ALTER TABLE public.catalog_orders
  ADD COLUMN IF NOT EXISTS reserved_until timestamptz,
  ADD COLUMN IF NOT EXISTS pdv_user_id uuid,
  ADD COLUMN IF NOT EXISTS pdv_at timestamptz;

GRANT UPDATE (reserved_until, pdv_user_id, pdv_at) ON public.catalog_orders TO authenticated;

CREATE INDEX IF NOT EXISTS idx_catalog_order_items_variant
  ON public.catalog_order_items (variant_id);

CREATE OR REPLACE FUNCTION public.catalog_reserved(
  p_tenant_id uuid,
  p_variant_ids uuid[] DEFAULT NULL,
  p_ignore_user uuid DEFAULT NULL
)
RETURNS TABLE (variant_id uuid, reserved integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT i.variant_id, SUM(i.quantity)::integer
  FROM public.catalog_order_items i
  JOIN public.catalog_orders o ON o.id = i.order_id
  WHERE o.tenant_id = p_tenant_id
    AND i.tenant_id = p_tenant_id
    AND i.variant_id IS NOT NULL
    AND o.status IN ('new', 'confirmed', 'ready')
    AND (o.reserved_until IS NULL OR o.reserved_until > now())
    AND (p_variant_ids IS NULL OR i.variant_id = ANY(p_variant_ids))
    AND NOT (
      p_ignore_user IS NOT NULL
      AND o.pdv_user_id = p_ignore_user
      AND o.pdv_at > now() - interval '2 hours'
    )
  GROUP BY i.variant_id
$$;

REVOKE ALL ON FUNCTION public.catalog_reserved(uuid, uuid[], uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.catalog_reserved(uuid, uuid[], uuid) TO service_role;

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
  v_reserved integer;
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
    tenant_id, order_number, customer_name, customer_phone, notes, fulfillment, modality, reserved_until
  ) VALUES (
    p_tenant_id, v_number, p_customer_name, p_customer_phone, COALESCE(p_notes, ''),
    CASE WHEN p_fulfillment = 'delivery' THEN 'delivery' ELSE 'pickup' END,
    v_modality,
    CASE WHEN v_settings.reservation_hours > 0 THEN now() + make_interval(hours => v_settings.reservation_hours) ELSE NULL END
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

    SELECT COALESCE(SUM(oi.quantity), 0)::integer INTO v_reserved
    FROM public.catalog_order_items oi
    JOIN public.catalog_orders oo ON oo.id = oi.order_id
    WHERE oi.variant_id = v_item.variant_id
      AND oi.tenant_id = p_tenant_id
      AND oo.id <> v_order_id
      AND oo.status IN ('new', 'confirmed', 'ready')
      AND (oo.reserved_until IS NULL OR oo.reserved_until > now());

    IF NOT COALESCE(v_variant.is_kit, false) AND v_variant.stock_quantity - v_reserved < v_item.quantity THEN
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
