import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { checkoutAppointment, checkoutSchema } from '@/server/modules/appointment-checkout';

export const POST = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = checkoutSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Dados de faturamento inválidos.');
  }

  const resultado = await checkoutAppointment(ctx, parsed.data);

  return Response.json({ ok: true, ...resultado, requestId: ctx.requestId });
});
