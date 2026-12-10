import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { openCash, openSchema } from '@/server/modules/cash';

export const POST = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = openSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Valor de abertura inválido.');
  }

  const id = await openCash(ctx, parsed.data);

  return Response.json({ ok: true, id, requestId: ctx.requestId }, { status: 201 });
});
