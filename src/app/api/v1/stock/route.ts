import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { adjustStock, stockSchema } from '@/server/modules/stock';

export const POST = withAuth(['owner', 'manager'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = stockSchema.safeParse(body);

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Ajuste de estoque inválido.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro, parsed.error.flatten());
  }

  await adjustStock(ctx, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
