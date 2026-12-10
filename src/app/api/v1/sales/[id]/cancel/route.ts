import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { cancelSale } from '@/server/modules/sales';

export const POST = withAuth<{ id: string }>(['owner', 'manager'], async (req, ctx) => {
  const id = z.string().uuid().safeParse(ctx.params.id);

  if (!id.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Identificador da venda inválido.');
  }

  const corpo = (await req.json().catch(() => ({}))) as { reason?: unknown };
  const motivo = typeof corpo.reason === 'string' ? corpo.reason.slice(0, 300) : '';

  await cancelSale(ctx, id.data, motivo);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
