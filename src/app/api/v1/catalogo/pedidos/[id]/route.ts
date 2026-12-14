import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { atualizarStatusPedido, obterPedido, statusSchema } from '@/server/modules/catalog-orders';

export const PATCH = withAuth<{ id: string }>(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const id = z.string().uuid().safeParse(ctx.params.id);

  if (!id.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Pedido inválido.');

  const parsed = statusSchema.safeParse(await parseJsonBody(req));

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Dados inválidos.');
  }

  await atualizarStatusPedido(ctx, id.data, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});

export const GET = withAuth<{ id: string }>(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const id = z.string().uuid().safeParse(ctx.params.id);

  if (!id.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Pedido inválido.');

  const pedido = await obterPedido(ctx, id.data);

  return Response.json({ pedido }, { headers: { 'Cache-Control': 'no-store' } });
});
