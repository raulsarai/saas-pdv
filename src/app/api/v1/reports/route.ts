import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { getReport, reportQuerySchema } from '@/server/modules/reports';
import { exigirHistorico } from '@/server/modules/plan-guard';

export const GET = withAuth(['owner', 'manager'], async (req, ctx) => {
  const url = new URL(req.url);
  const parsed = reportQuerySchema.safeParse({
    de: url.searchParams.get('de') ?? '',
    ate: url.searchParams.get('ate') ?? '',
  });

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Período inválido.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro);
  }

  await exigirHistorico(ctx.tenantId, parsed.data.de);

  const dados = await getReport(ctx, parsed.data);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});
