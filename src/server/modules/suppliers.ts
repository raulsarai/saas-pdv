import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { converterImagens } from '@/server/modules/images';

const texto = (max: number) => z.string().trim().max(max).default('');

const fornecedorSchema = z.object({
  id: z.string().uuid(),
  nome: z.string().trim().min(1, 'Informe o nome do fornecedor.').max(120),
  codigo: texto(40),
  documento: z
    .string()
    .trim()
    .max(20)
    .default('')
    .refine((valor) => {
      const digitos = valor.replace(/\D/g, '');
      return digitos === '' || digitos.length === 11 || digitos.length === 14;
    }, 'CPF deve ter 11 dígitos e CNPJ deve ter 14 dígitos.'),
  imagem: z.string().max(3_000_000).default(''),
  telefone: texto(20),
  email: z
    .string()
    .trim()
    .max(160)
    .default('')
    .refine((valor) => valor === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor), 'E-mail inválido.'),
  contato: texto(120),
  cep: texto(12),
  rua: texto(160),
  numero: texto(20),
  bairro: texto(100),
  cidade: texto(100),
  uf: texto(2),
  observacoes: texto(1000),
});

export const suppliersSchema = z.object({
  fornecedores: z.array(fornecedorSchema).max(1000),
});

export type SuppliersInput = z.infer<typeof suppliersSchema>;

type SupplierRow = {
  id: string;
  name: string;
  sku_code: string | null;
  document: string | null;
  phone: string | null;
  email: string | null;
  contact_name: string | null;
  logo_url: string | null;
  zip_code: string | null;
  street: string | null;
  street_number: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  notes: string | null;
};

export async function getSuppliers(ctx: AuthContext) {
  const { data, error } = await ctx.supabase
    .from('suppliers')
    .select(
      'id, name, sku_code, document, phone, email, contact_name, logo_url, zip_code, street, street_number, neighborhood, city, state, notes'
    )
    .eq('tenant_id', ctx.tenantId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'getSuppliers', message: error.message })
    );
    throw new ApiError(500, 'SUPPLIERS_READ_FAILED', 'Não foi possível ler os fornecedores.');
  }

  const fornecedores = ((data ?? []) as SupplierRow[]).map((item) => ({
    id: item.id,
    nome: item.name,
    codigo: item.sku_code ?? '',
    documento: item.document ?? '',
    imagem: item.logo_url ?? '',
    telefone: item.phone ?? '',
    email: item.email ?? '',
    contato: item.contact_name ?? '',
    cep: item.zip_code ?? '',
    rua: item.street ?? '',
    numero: item.street_number ?? '',
    bairro: item.neighborhood ?? '',
    cidade: item.city ?? '',
    uf: item.state ?? '',
    observacoes: item.notes ?? '',
  }));

  return { vazio: fornecedores.length === 0, fornecedores };
}

export async function saveSuppliers(ctx: AuthContext, input: SuppliersInput) {
  const codigos = new Set<string>();
  const documentos = new Set<string>();

  for (const item of input.fornecedores) {
    const codigo = item.codigo.toLowerCase();
    const documento = item.documento.replace(/\D/g, '');

    if (codigo) {
      if (codigos.has(codigo)) {
        throw new ApiError(422, 'DUPLICATE_SUPPLIER_CODE', 'Já existe um fornecedor com este SKU.');
      }
      codigos.add(codigo);
    }

    if (documento) {
      if (documentos.has(documento)) {
        throw new ApiError(422, 'DUPLICATE_SUPPLIER_DOCUMENT', 'Já existe um fornecedor com este CNPJ/CPF.');
      }
      documentos.add(documento);
    }
  }

  const fornecedores = await converterImagens(ctx, input.fornecedores, 'fornecedores');

  const { error } = await ctx.supabase.rpc('replace_suppliers', {
    p_tenant_id: ctx.tenantId,
    p_suppliers: fornecedores,
  });

  if (error) {
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(403, 'FORBIDDEN', 'Sem permissão para alterar fornecedores.');
    }

    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'saveSuppliers', message: error.message })
    );
    throw new ApiError(400, 'SUPPLIERS_SAVE_FAILED', error.message);
  }
}
