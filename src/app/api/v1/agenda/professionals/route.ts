import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import {
  archiveProfessional,
  getProfessionals,
  professionalSchema,
  saveProfessional,
} from '@/server/modules/agenda';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const dados = await getProfessionals(ctx);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});

export const PUT = withAuth(['owner', 'manager'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = professionalSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Profissional inválido.');
  }

  const id = await saveProfessional(ctx, parsed.data);

  return Response.json({ ok: true, id, requestId: ctx.requestId });
});

export const DELETE = withAuth(['owner', 'manager'], async (req, ctx) => {
  const id = z.string().uuid().safeParse(new URL(req.url).searchParams.get('id'));

  if (!id.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Profissional inválido.');

  await archiveProfessional(ctx, id.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
