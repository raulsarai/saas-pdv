import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { getProducts, productsSchema, saveProducts } from '@/server/modules/products';
import { validarLimitesProdutos } from '@/server/modules/plan-guard';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const dados = await getProducts(ctx);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});

export const PUT = withAuth(['owner', 'manager'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = productsSchema.safeParse(body);

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Produtos inválidos.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro, parsed.error.flatten());
  }

  await validarLimitesProdutos(ctx.tenantId, parsed.data.produtos);

  await saveProducts(ctx, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
