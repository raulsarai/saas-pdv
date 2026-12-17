import { withAuth } from '@/server/http/with-auth';
import { checkoutSchema, iniciarCheckout } from '@/server/modules/billing-checkout';

export const POST = withAuth(['owner'], async (req, ctx) => {
  const corpo = await req.json().catch(() => null);
  const entrada = checkoutSchema.safeParse(corpo);

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const resultado = await iniciarCheckout(ctx, entrada.data);

  return Response.json(resultado, { headers: { 'Cache-Control': 'no-store' } });
});
