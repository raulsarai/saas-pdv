-- Reabrir uma venda cancelada (somente proprietário), refazendo os efeitos da venda

CREATE OR REPLACE FUNCTION public.reopen_sale(
  p_tenant_id uuid,
  p_sale_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role public.member_role;
  v_sale record;
  v_refund numeric := 0;
BEGIN
  SELECT role INTO v_role
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id AND user_id = auth.uid();

  IF v_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Permissão negada';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'Informe o motivo da reabertura';
  END IF;

  SELECT s.id, s.status, s.receipt_number, s.total, s.customer_id,
         s.cashback_refunded, s.cancel_reason
  INTO v_sale
  FROM public.sales s
  WHERE s.id = p_sale_id AND s.tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Venda não encontrada';
  END IF;

  IF v_sale.status <> 'canceled' THEN
    RAISE EXCEPTION 'A venda não está cancelada';
  END IF;

  PERFORM 1
  FROM public.product_variants pv
  WHERE pv.tenant_id = p_tenant_id
    AND pv.id IN (
      SELECT si.variant_id FROM public.sale_items si
      WHERE si.sale_id = p_sale_id AND si.variant_id IS NOT NULL
      UNION
      SELECT sic.variant_id FROM public.sale_item_components sic
      JOIN public.sale_items si2 ON si2.id = sic.sale_item_id
      WHERE si2.sale_id = p_sale_id AND sic.variant_id IS NOT NULL
    )
  ORDER BY pv.id
  FOR UPDATE;

  IF EXISTS (
    WITH necessario AS (
      SELECT si.variant_id, SUM(si.quantity)::integer AS q
      FROM public.sale_items si
      LEFT JOIN public.products p ON p.id = si.product_id
      WHERE si.sale_id = p_sale_id AND si.variant_id IS NOT NULL
        AND NOT COALESCE(p.is_kit, false)
      GROUP BY si.variant_id
      UNION ALL
      SELECT sic.variant_id, SUM(sic.quantity)::integer
      FROM public.sale_item_components sic
      JOIN public.sale_items si ON si.id = sic.sale_item_id
      WHERE si.sale_id = p_sale_id AND sic.variant_id IS NOT NULL
      GROUP BY sic.variant_id
    ), total AS (
      SELECT variant_id, SUM(q)::integer AS q FROM necessario GROUP BY variant_id
    )
    SELECT 1 FROM total t
    JOIN public.product_variants pv ON pv.id = t.variant_id
    WHERE pv.tenant_id = p_tenant_id AND pv.stock_quantity < t.q
  ) THEN
    RAISE EXCEPTION 'Estoque insuficiente para reabrir a venda';
  END IF;

  WITH necessario AS (
    SELECT si.variant_id, SUM(si.quantity)::integer AS q
    FROM public.sale_items si
    LEFT JOIN public.products p ON p.id = si.product_id
    WHERE si.sale_id = p_sale_id AND si.variant_id IS NOT NULL
      AND NOT COALESCE(p.is_kit, false)
    GROUP BY si.variant_id
    UNION ALL
    SELECT sic.variant_id, SUM(sic.quantity)::integer
    FROM public.sale_item_components sic
    JOIN public.sale_items si ON si.id = sic.sale_item_id
    WHERE si.sale_id = p_sale_id AND sic.variant_id IS NOT NULL
    GROUP BY sic.variant_id
  ), total AS (
    SELECT variant_id, SUM(q)::integer AS q FROM necessario GROUP BY variant_id
  )
  UPDATE public.product_variants pv
  SET stock_quantity = pv.stock_quantity - t.q
  FROM total t
  WHERE pv.id = t.variant_id AND pv.tenant_id = p_tenant_id;

  UPDATE public.sales
  SET status = 'completed',
      canceled_at = NULL,
      canceled_by = NULL,
      canceled_by_email = NULL,
      canceled_by_role = NULL,
      cancel_reason = NULL
  WHERE id = p_sale_id;

  UPDATE public.sale_commissions
  SET status = 'approved'
  WHERE sale_id = p_sale_id AND kind = 'sale' AND status = 'canceled' AND payout_id IS NULL;

  UPDATE public.sale_commissions
  SET status = 'canceled'
  WHERE sale_id = p_sale_id AND kind = 'reversal' AND status = 'approved';

  SELECT COALESCE(SUM(amount), 0) INTO v_refund
  FROM public.sale_payments
  WHERE sale_id = p_sale_id AND lower(method) IN ('cashback', 'credito', 'crédito');

  IF v_refund > 0 AND v_sale.customer_id IS NOT NULL AND COALESCE(v_sale.cashback_refunded, false) THEN
    UPDATE public.customers
    SET cashback_balance = cashback_balance - v_refund
    WHERE id = v_sale.customer_id;

    UPDATE public.sales SET cashback_refunded = false WHERE id = p_sale_id;
  END IF;

  DELETE FROM public.cashback_movimentos
  WHERE sale_id = p_sale_id
    AND idempotency_key = 'cancel:' || p_sale_id::text;

  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  VALUES (
    p_tenant_id, auth.uid(), 'sale.reopen', 'sale', p_sale_id,
    jsonb_build_object(
      'reason', left(trim(p_reason), 300),
      'cancel_reason', v_sale.cancel_reason,
      'receipt', v_sale.receipt_number,
      'total', v_sale.total
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reopen_sale(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reopen_sale(uuid, uuid, text) TO authenticated;
