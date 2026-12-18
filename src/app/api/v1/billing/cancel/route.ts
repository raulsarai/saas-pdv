import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { executarCancelamento, previaCancelamento } from '@/server/modules/billing-cancel';

const schema = z.object({
  motivo: z.string().trim().max(300).optional().default(''),
  confirmar: z.literal(true, { message: 'Confirme o cancelamento.' }),
});

export const GET = withAuth(['owner'], async (_req, ctx) => {
  const previa = await previaCancelamento(ctx);

  return Response.json(previa, { headers: { 'Cache-Control': 'no-store' } });
});

export const POST = withAuth(['owner'], async (req, ctx) => {
  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const resultado = await executarCancelamento(ctx, entrada.data.motivo);

  return Response.json(resultado, { headers: { 'Cache-Control': 'no-store' } });
});
