ALTER TABLE public.commission_payouts
  ALTER COLUMN seller_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS professional_id uuid,
  ADD COLUMN IF NOT EXISTS professional_name text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_commission_payouts_professional'
  ) THEN
    ALTER TABLE public.commission_payouts
      ADD CONSTRAINT fk_commission_payouts_professional
      FOREIGN KEY (professional_id, tenant_id)
      REFERENCES public.professionals (id, tenant_id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_sale_commissions_professional'
  ) THEN
    ALTER TABLE public.sale_commissions
      ADD CONSTRAINT fk_sale_commissions_professional
      FOREIGN KEY (professional_id, tenant_id)
      REFERENCES public.professionals (id, tenant_id)
      ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_sale_commissions_professional
  ON public.sale_commissions (tenant_id, professional_id, status)
  WHERE professional_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_commission_payouts_professional
  ON public.commission_payouts (tenant_id, professional_id, paid_at DESC)
  WHERE professional_id IS NOT NULL;

DROP POLICY IF EXISTS sale_commissions_select ON public.sale_commissions;
CREATE POLICY sale_commissions_select ON public.sale_commissions
  FOR SELECT USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.is_tenant_admin(tenant_id)
      OR seller_id = auth.uid()
      OR (
        professional_id IS NOT NULL
        AND professional_id = public.restricted_professional_id(tenant_id)
      )
    )
  );

DROP POLICY IF EXISTS commission_payouts_select ON public.commission_payouts;
CREATE POLICY commission_payouts_select ON public.commission_payouts
  FOR SELECT USING (
    tenant_id IN (SELECT public.user_tenant_ids())
    AND (
      public.is_tenant_admin(tenant_id)
      OR (professional_id IS NULL AND seller_id = auth.uid())
      OR (
        professional_id IS NOT NULL
        AND professional_id = public.restricted_professional_id(tenant_id)
      )
    )
  );

CREATE OR REPLACE FUNCTION public.pay_commissions(
  p_tenant_id uuid,
  p_seller_id uuid,
  p_until date
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total numeric(12,2);
  v_payout uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Somente o proprietário paga comissões';
  END IF;

  PERFORM 1
  FROM public.sale_commissions sc
  WHERE sc.tenant_id = p_tenant_id
    AND sc.seller_id = p_seller_id
    AND sc.professional_id IS NULL
    AND sc.status = 'approved'
    AND sc.payout_id IS NULL
    AND (sc.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= p_until
  FOR UPDATE;

  SELECT COALESCE(SUM(sc.amount), 0)
  INTO v_total
  FROM public.sale_commissions sc
  WHERE sc.tenant_id = p_tenant_id
    AND sc.seller_id = p_seller_id
    AND sc.professional_id IS NULL
    AND sc.status = 'approved'
    AND sc.payout_id IS NULL
    AND (sc.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= p_until;

  IF v_total <= 0 THEN
    RAISE EXCEPTION 'Nada a pagar: o saldo do vendedor está zerado ou negativo';
  END IF;

  INSERT INTO public.commission_payouts (tenant_id, seller_id, until_date, total, paid_by)
  VALUES (p_tenant_id, p_seller_id, p_until, v_total, auth.uid())
  RETURNING id INTO v_payout;

  UPDATE public.sale_commissions sc
  SET status = 'paid', payout_id = v_payout
  WHERE sc.tenant_id = p_tenant_id
    AND sc.seller_id = p_seller_id
    AND sc.professional_id IS NULL
    AND sc.status = 'approved'
    AND sc.payout_id IS NULL
    AND (sc.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= p_until;

  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  VALUES (
    p_tenant_id, auth.uid(), 'commission.pay', 'commission_payout', v_payout,
    jsonb_build_object('seller', p_seller_id, 'until', p_until, 'total', v_total)
  );

  RETURN v_payout;
END;
$$;

CREATE OR REPLACE FUNCTION public.pay_professional_commissions(
  p_tenant_id uuid,
  p_professional_id uuid,
  p_until date
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total numeric(12,2);
  v_payout uuid;
  v_prof record;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Somente o proprietário paga comissões';
  END IF;

  SELECT id, name, member_user_id
  INTO v_prof
  FROM public.professionals
  WHERE tenant_id = p_tenant_id AND id = p_professional_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profissional não encontrado';
  END IF;

  PERFORM 1
  FROM public.sale_commissions sc
  WHERE sc.tenant_id = p_tenant_id
    AND sc.professional_id = p_professional_id
    AND sc.status = 'approved'
    AND sc.payout_id IS NULL
    AND (sc.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= p_until
  FOR UPDATE;

  SELECT COALESCE(SUM(sc.amount), 0)
  INTO v_total
  FROM public.sale_commissions sc
  WHERE sc.tenant_id = p_tenant_id
    AND sc.professional_id = p_professional_id
    AND sc.status = 'approved'
    AND sc.payout_id IS NULL
    AND (sc.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= p_until;

  IF v_total <= 0 THEN
    RAISE EXCEPTION 'Nada a pagar: o saldo do profissional está zerado ou negativo';
  END IF;

  INSERT INTO public.commission_payouts (
    tenant_id, seller_id, professional_id, professional_name, until_date, total, paid_by
  ) VALUES (
    p_tenant_id, v_prof.member_user_id, p_professional_id, v_prof.name, p_until, v_total, auth.uid()
  )
  RETURNING id INTO v_payout;

  UPDATE public.sale_commissions sc
  SET status = 'paid', payout_id = v_payout
  WHERE sc.tenant_id = p_tenant_id
    AND sc.professional_id = p_professional_id
    AND sc.status = 'approved'
    AND sc.payout_id IS NULL
    AND (sc.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= p_until;

  INSERT INTO public.audit_logs (tenant_id, user_id, action, entity, entity_id, payload)
  VALUES (
    p_tenant_id, auth.uid(), 'commission.pay_professional', 'commission_payout', v_payout,
    jsonb_build_object('professional', p_professional_id, 'name', v_prof.name, 'until', p_until, 'total', v_total)
  );

  RETURN v_payout;
END;
$$;

REVOKE ALL ON FUNCTION public.pay_commissions(uuid, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pay_commissions(uuid, uuid, date) TO authenticated;
REVOKE ALL ON FUNCTION public.pay_professional_commissions(uuid, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pay_professional_commissions(uuid, uuid, date) TO authenticated;
