import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { removeMember, roleSchema, updateMemberRole } from '@/server/modules/team';

export const PATCH = withAuth<{ id: string }>(['owner'], async (req, ctx) => {
  const id = z.string().uuid().safeParse(ctx.params.id);

  if (!id.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Identificador inválido.');
  }

  const parsed = roleSchema.safeParse(await parseJsonBody(req));

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Papel inválido.');
  }

  await updateMemberRole(ctx, id.data, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});

export const DELETE = withAuth<{ id: string }>(['owner'], async (_req, ctx) => {
  const id = z.string().uuid().safeParse(ctx.params.id);

  if (!id.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Identificador inválido.');
  }

  await removeMember(ctx, id.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
