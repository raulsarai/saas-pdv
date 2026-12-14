import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { registrarNoPdv } from '@/server/modules/catalog-orders';

export const POST = withAuth<{ id: string }>(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const id = z.string().uuid().safeParse(ctx.params.id);

  if (!id.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Pedido inválido.');

  await registrarNoPdv(ctx, id.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
