import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { getMaterials, materialsSchema, saveMaterials } from '@/server/modules/materials';

export const GET = withAuth(['owner', 'manager'], async (_req, ctx) => {
  const dados = await getMaterials(ctx);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});

export const PUT = withAuth(['owner', 'manager'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = materialsSchema.safeParse(body);

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Insumos inválidos.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro, parsed.error.flatten());
  }

  await saveMaterials(ctx, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
