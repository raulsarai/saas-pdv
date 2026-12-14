import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import {
  listStockLosses,
  lossQuerySchema,
  lossSchema,
  registerStockLoss,
} from '@/server/modules/stock-losses';

export const GET = withAuth(['owner', 'manager'], async (req, ctx) => {
  const parametros = Object.fromEntries(new URL(req.url).searchParams);
  const parsed = lossQuerySchema.safeParse(parametros);

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Período inválido.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro, parsed.error.flatten());
  }

  const dados = await listStockLosses(ctx, parsed.data);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});

export const POST = withAuth(['owner', 'manager'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = lossSchema.safeParse(body);

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Baixa de perda inválida.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro, parsed.error.flatten());
  }

  const resultado = await registerStockLoss(ctx, parsed.data);

  return Response.json({ ok: true, id: resultado.id, requestId: ctx.requestId });
});
