import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { createSale, createSaleSchema, getSales } from '@/server/modules/sales';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const dados = await getSales(ctx);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});

export const POST = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = createSaleSchema.safeParse(body);

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Dados da venda inválidos.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro, parsed.error.flatten());
  }

  const resultado = await createSale(ctx, parsed.data);

  return Response.json(
    { cupom: resultado.cupom, vendas: resultado.vendas, requestId: ctx.requestId },
    { status: 201 }
  );
});
