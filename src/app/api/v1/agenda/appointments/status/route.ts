import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { changeStatus, statusSchema } from '@/server/modules/appointments';

export const PUT = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = statusSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Status inválido.');
  }

  await changeStatus(ctx, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
