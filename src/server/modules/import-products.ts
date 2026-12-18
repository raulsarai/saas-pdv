import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export const importarPlanilhaSchema = z.object({
  itens: z
    .array(
      z.object({
        sku: z.string().trim().min(1).max(120),
        retail_price: z.number().nonnegative().optional(),
        wholesale_price: z.number().nonnegative().optional(),
        stock: z.number().int().nonnegative().optional(),
      }),
    )
    .min(1)
    .max(2000),
});

export type ResultadoImportacao = {
  atualizados: number;
  nao_encontrados: string[];
  invalidos: { sku: string; motivo: string }[];
};

export async function importarPlanilha(
  ctx: AuthContext,
  input: z.infer<typeof importarPlanilhaSchema>,
): Promise<ResultadoImportacao> {
  const { data, error } = await ctx.supabase.rpc('importar_produtos_planilha', {
    p_tenant_id: ctx.tenantId,
    p_itens: input.itens,
  });

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', where: 'importarPlanilha', message: error.message }),
    );
    throw new ApiError(400, 'IMPORT_FAILED', error.message);
  }

  return data as ResultadoImportacao;
}
