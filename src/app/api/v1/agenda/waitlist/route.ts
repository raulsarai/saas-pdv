import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { addToWaitlist, getWaitlist, removeFromWaitlist, waitlistSchema } from '@/server/modules/appointments';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const dados = await getWaitlist(ctx);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});

export const PUT = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = waitlistSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Dados inválidos.');
  }

  await addToWaitlist(ctx, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});

export const DELETE = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const id = z.string().uuid().safeParse(new URL(req.url).searchParams.get('id'));

  if (!id.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Registro inválido.');

  await removeFromWaitlist(ctx, id.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
