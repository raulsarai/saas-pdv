-- Clientes: cadastro com contato, documento e endereço

CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  document text,
  phone text,
  email text,
  birth_date date,
  zip_code text,
  street text,
  street_number text,
  neighborhood text,
  city text,
  state text,
  notes text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS document text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS birth_date date;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS zip_code text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS street text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS street_number text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS neighborhood text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS state text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS notes text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS active boolean DEFAULT true;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_tenant_document
  ON public.customers (tenant_id, regexp_replace(document, '\D', '', 'g'))
  WHERE document IS NOT NULL AND document <> '';

CREATE INDEX IF NOT EXISTS idx_customers_tenant_name
  ON public.customers (tenant_id, lower(name));

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS customers_select ON public.customers;
DROP POLICY IF EXISTS customers_write ON public.customers;

CREATE POLICY customers_select ON public.customers
  FOR SELECT USING (tenant_id IN (SELECT public.user_tenant_ids()));
CREATE POLICY customers_write ON public.customers
  FOR ALL USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));
