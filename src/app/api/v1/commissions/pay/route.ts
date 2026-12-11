import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { payCommissions, payCommissionSchema } from '@/server/modules/commissions';

export const POST = withAuth(['owner'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = payCommissionSchema.safeParse(body);

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Dados inválidos.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro, parsed.error.flatten());
  }

  const resultado = await payCommissions(ctx, parsed.data);

  return Response.json({ ok: true, ...resultado, requestId: ctx.requestId });
});
