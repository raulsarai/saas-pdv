import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { customerUpdateSchema, deleteCustomer, updateCustomer } from '@/server/modules/customers';

export const PATCH = withAuth<{ id: string }>(['owner', 'manager'], async (req, ctx) => {
  const id = z.string().uuid().safeParse(ctx.params.id);

  if (!id.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Identificador inválido.');
  }

  const parsed = customerUpdateSchema.safeParse(await parseJsonBody(req));

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Dados inválidos.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro);
  }

  await updateCustomer(ctx, id.data, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});

export const DELETE = withAuth<{ id: string }>(['owner', 'manager'], async (_req, ctx) => {
  const id = z.string().uuid().safeParse(ctx.params.id);

  if (!id.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Identificador inválido.');
  }

  await deleteCustomer(ctx, id.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
