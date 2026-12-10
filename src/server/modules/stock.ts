import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export const stockSchema = z.object({
  items: z
    .array(
      z.object({
        variant_id: z.string().uuid(),
        stock: z.number().int().min(0).max(1_000_000),
      })
    )
    .min(1)
    .max(500),
});

export async function adjustStock(ctx: AuthContext, input: z.infer<typeof stockSchema>) {
  const { error } = await ctx.supabase.rpc('adjust_stock', {
    p_tenant_id: ctx.tenantId,
    p_items: input.items,
  });

  if (error) {
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(403, 'FORBIDDEN', 'Sem permissão para ajustar estoque.');
    }

    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'adjustStock', message: error.message })
    );
    throw new ApiError(400, 'STOCK_ADJUST_FAILED', error.message);
  }
}
