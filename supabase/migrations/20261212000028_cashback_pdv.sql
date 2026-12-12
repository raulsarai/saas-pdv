-- Resgate de cashback no PDV (saldo, débito e estorno)

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS cashback_balance numeric(12,2) NOT NULL DEFAULT 0;

ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS cashback_refunded boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.saldo_cashback_por_nome(p_nome text)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(MAX(c.cashback_balance), 0)
  FROM public.customers c
  WHERE c.tenant_id IN (SELECT public.user_tenant_ids())
    AND lower(trim(c.name)) = lower(trim(p_nome));
$$;

CREATE OR REPLACE FUNCTION public.debitar_cashback_da_venda()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cliente uuid;
  v_saldo numeric;
BEGIN
  IF lower(NEW.method) NOT IN ('cashback', 'credito', 'crédito') THEN
    RETURN NEW;
  END IF;

  SELECT customer_id INTO v_cliente
  FROM public.sales
  WHERE id = NEW.sale_id;

  IF v_cliente IS NULL THEN
    RAISE EXCEPTION 'Cashback exige um cliente identificado na venda';
  END IF;

  SELECT cashback_balance INTO v_saldo
  FROM public.customers
  WHERE id = v_cliente
  FOR UPDATE;

  IF v_saldo IS NULL OR v_saldo + 0.001 < NEW.amount THEN
    RAISE EXCEPTION 'Saldo de cashback insuficiente. Disponível: %', COALESCE(v_saldo, 0);
  END IF;

  UPDATE public.customers
  SET cashback_balance = cashback_balance - NEW.amount
  WHERE id = v_cliente;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_debitar_cashback ON public.sale_payments;
CREATE TRIGGER trg_debitar_cashback
  AFTER INSERT ON public.sale_payments
  FOR EACH ROW EXECUTE FUNCTION public.debitar_cashback_da_venda();

CREATE OR REPLACE FUNCTION public.estornar_cashback_da_venda()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total numeric;
BEGIN
  IF NEW.status <> 'cancelled' OR OLD.status = 'cancelled' OR NEW.cashback_refunded THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_total
  FROM public.sale_payments
  WHERE sale_id = NEW.id
    AND lower(method) IN ('cashback', 'credito', 'crédito');

  IF v_total > 0 AND NEW.customer_id IS NOT NULL THEN
    UPDATE public.customers
    SET cashback_balance = cashback_balance + v_total
    WHERE id = NEW.customer_id;
  END IF;

  NEW.cashback_refunded := true;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_estornar_cashback ON public.sales;
CREATE TRIGGER trg_estornar_cashback
  BEFORE UPDATE OF status ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.estornar_cashback_da_venda();

REVOKE ALL ON FUNCTION public.saldo_cashback_por_nome(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.saldo_cashback_por_nome(text) TO authenticated;
