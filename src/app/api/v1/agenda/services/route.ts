import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { archiveService, getCatalog, saveService, serviceSchema } from '@/server/modules/agenda';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const dados = await getCatalog(ctx);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});

export const PUT = withAuth(['owner', 'manager'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = serviceSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Serviço inválido.');
  }

  await saveService(ctx, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});

export const DELETE = withAuth(['owner', 'manager'], async (req, ctx) => {
  const id = z.string().uuid().safeParse(new URL(req.url).searchParams.get('id'));

  if (!id.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Serviço inválido.');

  await archiveService(ctx, id.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
