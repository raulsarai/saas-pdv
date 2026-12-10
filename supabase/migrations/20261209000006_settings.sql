-- Configurações da loja sincronizáveis (empresa, regras comerciais, cupom, aparência e login)

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS app_config jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.save_settings(
  p_tenant_id uuid,
  p_config jsonb,
  p_login jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Permissão negada para alterar configurações';
  END IF;

  INSERT INTO public.store_settings (tenant_id)
  VALUES (p_tenant_id)
  ON CONFLICT (tenant_id) DO NOTHING;

  UPDATE public.store_settings s SET
    app_config = p_config,
    login_config = COALESCE(p_login, '{}'::jsonb),
    card_fee_pct = COALESCE((p_config #>> '{comercial,taxaCartao}')::numeric, s.card_fee_pct),
    sales_tax_pct = COALESCE((p_config #>> '{comercial,impostos}')::numeric, s.sales_tax_pct),
    fixed_cost_pct = COALESCE((p_config #>> '{comercial,custoFixoRateado}')::numeric, s.fixed_cost_pct),
    retail_margin_pct = COALESCE((p_config #>> '{comercial,margemVarejo}')::numeric, s.retail_margin_pct),
    wholesale_margin_pct = COALESCE((p_config #>> '{comercial,margemAtacado}')::numeric, s.wholesale_margin_pct),
    allow_retail = COALESCE((p_config #>> '{comercial,vendaVarejo}')::boolean, s.allow_retail),
    allow_wholesale = COALESCE((p_config #>> '{comercial,vendaAtacado}')::boolean, s.allow_wholesale),
    low_stock_threshold = COALESCE((p_config #>> '{comercial,estoqueBaixo}')::integer, s.low_stock_threshold),
    max_pdv_discount_pct = COALESCE((p_config #>> '{comercial,descontoMaximo}')::numeric, s.max_pdv_discount_pct),
    monthly_revenue_goal = COALESCE((p_config #>> '{comercial,metaMensal}')::numeric, s.monthly_revenue_goal),
    default_payment_method = COALESCE(p_config #>> '{comercial,formaPagamentoPadrao}', s.default_payment_method),
    require_customer_name = COALESCE((p_config #>> '{comercial,exigirCliente}')::boolean, s.require_customer_name),
    receipt_title = COALESCE(p_config #>> '{cupom,titulo}', s.receipt_title),
    receipt_footer = COALESCE(p_config #>> '{cupom,rodape}', s.receipt_footer),
    show_logo_on_receipt = COALESCE((p_config #>> '{cupom,mostrarLogo}')::boolean, s.show_logo_on_receipt),
    show_company_data_on_receipt = COALESCE((p_config #>> '{cupom,mostrarEmpresa}')::boolean, s.show_company_data_on_receipt),
    show_non_fiscal_warning = COALESCE((p_config #>> '{cupom,mostrarAvisoFiscal}')::boolean, s.show_non_fiscal_warning)
  WHERE s.tenant_id = p_tenant_id;

  UPDATE public.tenants t SET
    name = COALESCE(NULLIF(p_config #>> '{empresa,nome}', ''), t.name),
    slogan = NULLIF(p_config #>> '{empresa,slogan}', ''),
    legal_name = NULLIF(p_config #>> '{empresa,razaoSocial}', ''),
    document = NULLIF(p_config #>> '{empresa,documento}', ''),
    phone = NULLIF(p_config #>> '{empresa,telefone}', ''),
    email = NULLIF(p_config #>> '{empresa,email}', ''),
    website = NULLIF(p_config #>> '{empresa,site}', ''),
    instagram = NULLIF(p_config #>> '{empresa,instagram}', ''),
    zip_code = NULLIF(p_config #>> '{empresa,cep}', ''),
    street = NULLIF(p_config #>> '{empresa,rua}', ''),
    street_number = NULLIF(p_config #>> '{empresa,numero}', ''),
    neighborhood = NULLIF(p_config #>> '{empresa,bairro}', ''),
    city = NULLIF(p_config #>> '{empresa,cidade}', ''),
    state = NULLIF(p_config #>> '{empresa,uf}', '')
  WHERE t.id = p_tenant_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_settings(uuid, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_settings(uuid, jsonb, jsonb) TO authenticated;
