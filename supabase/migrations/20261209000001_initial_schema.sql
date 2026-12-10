CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE public.member_role AS ENUM ('owner', 'manager', 'cashier');
CREATE TYPE public.sale_modality AS ENUM ('varejo', 'atacado');
CREATE TYPE public.sale_status AS ENUM ('completed', 'canceled');
CREATE TYPE public.cash_movement_type AS ENUM ('opening', 'supply', 'bleed', 'sale', 'refund');

CREATE TABLE public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  legal_name text,
  document text,
  slogan text,
  logo_url text,
  phone text,
  email text,
  website text,
  instagram text,
  zip_code text,
  street text,
  street_number text,
  neighborhood text,
  city text,
  state text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.tenant_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.member_role NOT NULL DEFAULT 'cashier',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id)
);

CREATE TABLE public.store_settings (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  next_receipt_number bigint NOT NULL DEFAULT 1,
  card_fee_pct numeric(5,2) NOT NULL DEFAULT 3.99,
  sales_tax_pct numeric(5,2) NOT NULL DEFAULT 6.00,
  fixed_cost_pct numeric(5,2) NOT NULL DEFAULT 10.00,
  retail_margin_pct numeric(5,2) NOT NULL DEFAULT 35.00,
  wholesale_margin_pct numeric(5,2) NOT NULL DEFAULT 20.00,
  allow_retail boolean NOT NULL DEFAULT true,
  allow_wholesale boolean NOT NULL DEFAULT true,
  low_stock_threshold integer NOT NULL DEFAULT 2,
  max_pdv_discount_pct numeric(5,2) NOT NULL DEFAULT 100.00,
  monthly_revenue_goal numeric(12,2) NOT NULL DEFAULT 0.00,
  accepted_payment_methods jsonb NOT NULL DEFAULT '["dinheiro","pix","debito","credito"]'::jsonb,
  default_payment_method text NOT NULL DEFAULT 'pix',
  require_customer_name boolean NOT NULL DEFAULT false,
  receipt_title text NOT NULL DEFAULT 'CUPOM DE VENDA',
  receipt_footer text NOT NULL DEFAULT 'Obrigado pela preferência!',
  show_logo_on_receipt boolean NOT NULL DEFAULT true,
  show_company_data_on_receipt boolean NOT NULL DEFAULT true,
  show_non_fiscal_warning boolean NOT NULL DEFAULT true,
  login_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  theme_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.subcategories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.attributes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.attribute_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  attribute_id uuid NOT NULL REFERENCES public.attributes(id) ON DELETE CASCADE,
  value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  sku_code text,
  document text,
  phone text,
  email text,
  contact_name text,
  logo_url text,
  zip_code text,
  street text,
  street_number text,
  neighborhood text,
  city text,
  state text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  subcategory_id uuid REFERENCES public.subcategories(id) ON DELETE SET NULL,
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  name text NOT NULL,
  image_url text,
  purchase_type text NOT NULL DEFAULT 'atacado',
  enabled_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  unit_cost numeric(12,2) NOT NULL DEFAULT 0.00,
  card_fee_pct numeric(5,2) NOT NULL DEFAULT 3.99,
  sales_tax_pct numeric(5,2) NOT NULL DEFAULT 6.00,
  fixed_cost_pct numeric(5,2) NOT NULL DEFAULT 10.00,
  retail_margin_pct numeric(5,2) NOT NULL DEFAULT 35.00,
  wholesale_margin_pct numeric(5,2) NOT NULL DEFAULT 20.00,
  retail_price numeric(12,2) NOT NULL DEFAULT 0.00,
  wholesale_price numeric(12,2) NOT NULL DEFAULT 0.00,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku text,
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  stock_quantity integer NOT NULL DEFAULT 0,
  unit_cost numeric(12,2) NOT NULL DEFAULT 0.00,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_variants_tenant_sku_unique
  ON public.product_variants(tenant_id, sku)
  WHERE sku IS NOT NULL AND sku <> '';

CREATE TABLE public.cash_registers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  opened_by uuid NOT NULL REFERENCES auth.users(id),
  closed_by uuid REFERENCES auth.users(id),
  opening_balance numeric(12,2) NOT NULL DEFAULT 0.00,
  closing_balance numeric(12,2),
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);

CREATE TABLE public.sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  cash_register_id uuid REFERENCES public.cash_registers(id) ON DELETE SET NULL,
  seller_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  receipt_number bigint NOT NULL,
  idempotency_key text,
  customer_name text,
  subtotal numeric(12,2) NOT NULL DEFAULT 0.00,
  discount numeric(12,2) NOT NULL DEFAULT 0.00,
  total numeric(12,2) NOT NULL DEFAULT 0.00,
  total_cost numeric(12,2) NOT NULL DEFAULT 0.00,
  embedded_costs numeric(12,2) NOT NULL DEFAULT 0.00,
  net_profit numeric(12,2) NOT NULL DEFAULT 0.00,
  status public.sale_status NOT NULL DEFAULT 'completed',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, receipt_number),
  UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE public.sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  sku text,
  modality public.sale_modality NOT NULL DEFAULT 'varejo',
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL,
  unit_cost numeric(12,2) NOT NULL,
  embedded_cost_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  line_total numeric(12,2) NOT NULL
);

CREATE TABLE public.sale_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  method text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.cash_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  cash_register_id uuid NOT NULL REFERENCES public.cash_registers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id),
  type public.cash_movement_type NOT NULL,
  amount numeric(12,2) NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id),
  action text NOT NULL,
  entity text NOT NULL,
  entity_id uuid,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_tenant_members_user ON public.tenant_members(user_id, created_at);
CREATE INDEX idx_products_tenant ON public.products(tenant_id);
CREATE INDEX idx_variants_tenant_product ON public.product_variants(tenant_id, product_id);
CREATE INDEX idx_sales_tenant_created ON public.sales(tenant_id, created_at DESC);
CREATE INDEX idx_sale_items_sale ON public.sale_items(sale_id);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_tenants_updated_at BEFORE UPDATE ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_store_settings_updated_at BEFORE UPDATE ON public.store_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_categories_updated_at BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_subcategories_updated_at BEFORE UPDATE ON public.subcategories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_suppliers_updated_at BEFORE UPDATE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_product_variants_updated_at BEFORE UPDATE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.user_tenant_ids()
RETURNS SETOF uuid
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
  SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_admin(target_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_members
    WHERE tenant_id = target_tenant_id
      AND user_id = auth.uid()
      AND role IN ('owner', 'manager')
  );
$$;

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subcategories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attribute_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_registers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenants_select ON public.tenants FOR SELECT USING (id IN (SELECT public.user_tenant_ids()));
CREATE POLICY tenants_update ON public.tenants FOR UPDATE USING (public.is_tenant_admin(id));
CREATE POLICY tenant_members_select ON public.tenant_members FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY tenant_members_manage ON public.tenant_members FOR ALL USING (public.is_tenant_admin(tenant_id));
CREATE POLICY store_settings_select ON public.store_settings FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY store_settings_manage ON public.store_settings FOR ALL USING (public.is_tenant_admin(tenant_id));
CREATE POLICY categories_all ON public.categories FOR ALL USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY subcategories_all ON public.subcategories FOR ALL USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY attributes_all ON public.attributes FOR ALL USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY attribute_options_all ON public.attribute_options FOR ALL USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY suppliers_all ON public.suppliers FOR ALL USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY products_all ON public.products FOR ALL USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY product_variants_all ON public.product_variants FOR ALL USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY cash_registers_all ON public.cash_registers FOR ALL USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY sales_all ON public.sales FOR ALL USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY sale_items_all ON public.sale_items FOR ALL USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY sale_payments_all ON public.sale_payments FOR ALL USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY cash_movements_all ON public.cash_movements FOR ALL USING (tenant_id IN (SELECT public.user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY audit_logs_select ON public.audit_logs FOR SELECT USING (public.is_tenant_admin(tenant_id));
CREATE POLICY audit_logs_insert ON public.audit_logs FOR INSERT WITH CHECK (tenant_id IN (SELECT public.user_tenant_ids()));