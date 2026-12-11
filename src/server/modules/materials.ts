import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

const materialSchema = z.object({
  id: z.string().uuid(),
  nome: z.string().trim().min(1, 'Informe o nome do insumo.').max(120),
  unidade: z.string().trim().min(1).max(12).default('un'),
  precoEmbalagem: z.number().min(0).max(1_000_000_000),
  qtdEmbalagem: z
    .number()
    .gt(0, 'A quantidade da embalagem deve ser maior que zero.')
    .max(1_000_000_000),
  ativo: z.boolean().default(true),
  observacoes: z.string().trim().max(500).default(''),
});

export const materialsSchema = z.object({
  insumos: z.array(materialSchema).max(2000),
});

export type MaterialsInput = z.infer<typeof materialsSchema>;

type MaterialRow = {
  id: string;
  name: string;
  unit: string;
  pack_price: number;
  pack_quantity: number;
  active: boolean;
  notes: string | null;
};

export async function getMaterials(ctx: AuthContext) {
  const { data, error } = await ctx.supabase
    .from('materials')
    .select('id, name, unit, pack_price, pack_quantity, active, notes')
    .eq('tenant_id', ctx.tenantId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'getMaterials', message: error.message })
    );
    throw new ApiError(500, 'MATERIALS_READ_FAILED', 'Não foi possível ler os insumos.');
  }

  const insumos = ((data ?? []) as MaterialRow[]).map((item) => ({
    id: item.id,
    nome: item.name,
    unidade: item.unit,
    precoEmbalagem: Number(item.pack_price),
    qtdEmbalagem: Number(item.pack_quantity),
    ativo: item.active,
    observacoes: item.notes ?? '',
  }));

  return { vazio: insumos.length === 0, insumos };
}

export async function saveMaterials(ctx: AuthContext, input: MaterialsInput) {
  const nomes = new Set<string>();

  for (const item of input.insumos) {
    const nome = item.nome.toLowerCase();

    if (nomes.has(nome)) {
      throw new ApiError(422, 'DUPLICATE_MATERIAL_NAME', `Já existe um insumo chamado ${item.nome}.`);
    }

    nomes.add(nome);
  }

  const { error } = await ctx.supabase.rpc('replace_materials', {
    p_tenant_id: ctx.tenantId,
    p_materials: input.insumos,
  });

  if (error) {
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(403, 'FORBIDDEN', 'Sem permissão para alterar insumos.');
    }

    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'saveMaterials', message: error.message })
    );
    throw new ApiError(400, 'MATERIALS_SAVE_FAILED', error.message);
  }
}
