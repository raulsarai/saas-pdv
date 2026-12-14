import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { applySegmentTemplate, templateSchema } from '@/server/modules/agenda';

export const POST = withAuth(['owner', 'manager'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = templateSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Modelo inválido.');
  }

  const resultado = await applySegmentTemplate(ctx, parsed.data);

  return Response.json({ ok: true, ...resultado, requestId: ctx.requestId });
});
