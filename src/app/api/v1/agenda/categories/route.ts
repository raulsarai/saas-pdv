import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { categorySchema, deleteCategory, saveCategory } from '@/server/modules/agenda';

export const PUT = withAuth(['owner', 'manager'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = categorySchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Categoria inválida.');
  }

  await saveCategory(ctx, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});

export const DELETE = withAuth(['owner', 'manager'], async (req, ctx) => {
  const id = z.string().uuid().safeParse(new URL(req.url).searchParams.get('id'));

  if (!id.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Categoria inválida.');

  await deleteCategory(ctx, id.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
