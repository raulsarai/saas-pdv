import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { closeCash, closeSchema } from '@/server/modules/cash';

// A permissão do operador é conferida no banco (configuração "Funcionários podem fechar o caixa")
export const POST = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = closeSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Dados de fechamento inválidos.');
  }

  const resultado = await closeCash(ctx, parsed.data);

  return Response.json({ ok: true, ...resultado, requestId: ctx.requestId });
});
