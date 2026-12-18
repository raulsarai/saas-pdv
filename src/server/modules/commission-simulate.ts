import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export const simulacaoSchema = z.object({
  itens: z
    .array(
      z.object({
        variant_id: z.string().uuid(),
        modality: z.enum(['varejo', 'atacado']).default('varejo'),
        quantity: z.number().int().positive().max(9999),
        unit_price: z.number().nonnegative().optional(),
      }),
    )
    .max(200),
  desconto: z.number().nonnegative().default(0),
  vendedorId: z.string().uuid().nullable().optional(),
});

export type SimulacaoComissao = {
  liberado: boolean;
  ativo?: boolean;
  isento?: boolean;
  base?: string;
  total: number;
  linhas: { produto: string; percentual: number; base: number; valor: number }[];
};

export async function simularComissao(
  ctx: AuthContext,
  input: z.infer<typeof simulacaoSchema>,
): Promise<SimulacaoComissao> {
  const { data, error } = await ctx.supabase.rpc('simular_comissao', {
    p_tenant_id: ctx.tenantId,
    p_items: input.itens,
    p_desconto: input.desconto,
    p_seller_user_id: input.vendedorId ?? null,
  });

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', where: 'simularComissao', message: error.message }),
    );
    throw new ApiError(400, 'COMMISSION_FAILED', 'Não foi possível calcular a comissão.');
  }

  return data as SimulacaoComissao;
}
