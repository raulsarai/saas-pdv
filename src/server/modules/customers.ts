import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

const texto = (max: number) => z.string().trim().max(max).default('');

export const customerSchema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome do cliente.').max(120),
  documento: z
    .string()
    .trim()
    .max(20)
    .default('')
    .refine((valor) => {
      const digitos = valor.replace(/\D/g, '');
      return digitos === '' || digitos.length === 11 || digitos.length === 14;
    }, 'CPF deve ter 11 dígitos e CNPJ deve ter 14 dígitos.'),
  telefone: z
    .string()
    .trim()
    .max(20)
    .default('')
    .refine((valor) => {
      const digitos = valor.replace(/\D/g, '');
      return digitos.length === 11 && digitos[2] === '9';
    }, 'Informe um celular válido com DDD, por exemplo (11) 99999-9999.'),
  email: z
    .string()
    .trim()
    .max(160)
    .default('')
    .refine((valor) => valor === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor), 'E-mail inválido.'),
  nascimento: z
    .string()
    .max(10)
    .default('')
    .refine((valor) => valor === '' || /^\d{4}-\d{2}-\d{2}$/.test(valor), 'Data inválida.'),
  cep: texto(12),
  rua: texto(160),
  numero: texto(20),
  bairro: texto(100),
  cidade: texto(100),
  uf: texto(2),
  observacoes: texto(1000),
});

export const customerUpdateSchema = customerSchema.partial();

export type CustomerInput = z.infer<typeof customerSchema>;

type CustomerRow = {
  id: string;
  name: string;
  document: string | null;
  phone: string | null;
  email: string | null;
  birth_date: string | null;
  zip_code: string | null;
  street: string | null;
  street_number: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  notes: string | null;
};

function mapear(item: CustomerRow) {
  return {
    id: item.id,
    nome: item.name,
    documento: item.document ?? '',
    telefone: item.phone ?? '',
    email: item.email ?? '',
    nascimento: item.birth_date ?? '',
    cep: item.zip_code ?? '',
    rua: item.street ?? '',
    numero: item.street_number ?? '',
    bairro: item.neighborhood ?? '',
    cidade: item.city ?? '',
    uf: item.state ?? '',
    observacoes: item.notes ?? '',
  };
}

export async function getCustomers(ctx: AuthContext, busca: string) {
  let consulta = ctx.supabase
    .from('customers')
    .select(
      'id, name, document, phone, email, birth_date, zip_code, street, street_number, neighborhood, city, state, notes'
    )
    .eq('tenant_id', ctx.tenantId)
    .order('name', { ascending: true })
    .limit(1000);

  if (busca) {
    consulta = consulta.or(`name.ilike.%${busca}%,phone.ilike.%${busca}%,email.ilike.%${busca}%`);
  }

  const { data, error } = await consulta;

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'getCustomers', message: error.message })
    );
    throw new ApiError(500, 'CUSTOMERS_READ_FAILED', 'Não foi possível ler os clientes.');
  }

  return { clientes: ((data ?? []) as CustomerRow[]).map(mapear) };
}

function dadosParaBanco(input: CustomerInput) {
  return {
    name: input.nome,
    document: input.documento || null,
    phone: input.telefone || null,
    email: input.email || null,
    birth_date: input.nascimento || null,
    zip_code: input.cep || null,
    street: input.rua || null,
    street_number: input.numero || null,
    neighborhood: input.bairro || null,
    city: input.cidade || null,
    state: input.uf || null,
    notes: input.observacoes || null,
  };
}

function tratarErro(error: { code?: string; message: string }) {
  if (error.code === '23505') {
    throw new ApiError(422, 'DUPLICATE_DOCUMENT', 'Já existe um cliente com este CPF/CNPJ.');
  }

  throw new ApiError(400, 'CUSTOMER_SAVE_FAILED', error.message);
}

export async function createCustomer(ctx: AuthContext, input: CustomerInput) {
  const { data, error } = await ctx.supabase
    .from('customers')
    .insert({ ...dadosParaBanco(input), tenant_id: ctx.tenantId })
    .select('id')
    .single();

  if (error) tratarErro(error);

  return { id: data?.id as string };
}

export async function updateCustomer(
  ctx: AuthContext,
  id: string,
  input: Partial<CustomerInput>
) {
  const dados: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (input.nome !== undefined) dados.name = input.nome;
  if (input.documento !== undefined) dados.document = input.documento || null;
  if (input.telefone !== undefined) dados.phone = input.telefone || null;
  if (input.email !== undefined) dados.email = input.email || null;
  if (input.nascimento !== undefined) dados.birth_date = input.nascimento || null;
  if (input.cep !== undefined) dados.zip_code = input.cep || null;
  if (input.rua !== undefined) dados.street = input.rua || null;
  if (input.numero !== undefined) dados.street_number = input.numero || null;
  if (input.bairro !== undefined) dados.neighborhood = input.bairro || null;
  if (input.cidade !== undefined) dados.city = input.cidade || null;
  if (input.uf !== undefined) dados.state = input.uf || null;
  if (input.observacoes !== undefined) dados.notes = input.observacoes || null;

  const { error } = await ctx.supabase
    .from('customers')
    .update(dados)
    .eq('id', id)
    .eq('tenant_id', ctx.tenantId);

  if (error) tratarErro(error);
}

export async function deleteCustomer(ctx: AuthContext, id: string) {
  const { error } = await ctx.supabase
    .from('customers')
    .delete()
    .eq('id', id)
    .eq('tenant_id', ctx.tenantId);

  if (error) {
    throw new ApiError(400, 'CUSTOMER_DELETE_FAILED', error.message);
  }
}
