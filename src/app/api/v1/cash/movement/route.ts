import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { addMovement, movementSchema } from '@/server/modules/cash';

export const POST = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = movementSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Movimento de caixa inválido.');
  }

  await addMovement(ctx, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId }, { status: 201 });
});
