import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { vendaSchema, vincularVenda } from '@/server/modules/catalog-orders';

export const POST = withAuth<{ id: string }>(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const id = z.string().uuid().safeParse(ctx.params.id);

  if (!id.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Pedido inválido.');

  const parsed = vendaSchema.safeParse(await parseJsonBody(req));

  if (!parsed.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Venda inválida.');

  await vincularVenda(ctx, id.data, parsed.data.saleId);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
