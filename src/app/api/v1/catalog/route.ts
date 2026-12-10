import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { catalogSchema, getCatalog, saveCatalog } from '@/server/modules/catalog';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const catalogo = await getCatalog(ctx);

  return Response.json(catalogo, { headers: { 'Cache-Control': 'no-store' } });
});

export const PUT = withAuth(['owner', 'manager'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = catalogSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Catálogo inválido.', parsed.error.flatten());
  }

  await saveCatalog(ctx, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
