import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { getProfitReport, profitQuerySchema } from '@/server/modules/profit';
import { montarCsv } from '@/server/modules/profit-calc';

export const GET = withAuth(['owner', 'manager'], async (req, ctx) => {
  const url = new URL(req.url);
  const parsed = profitQuerySchema.safeParse({
    de: url.searchParams.get('de') ?? '',
    ate: url.searchParams.get('ate') ?? '',
    formato: url.searchParams.get('formato') ?? undefined,
    visao: url.searchParams.get('visao') ?? undefined,
  });

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Período inválido.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro);
  }

  const dados = await getProfitReport(ctx, { de: parsed.data.de, ate: parsed.data.ate });

  if (parsed.data.formato === 'csv') {
    const nome = `lucro-${parsed.data.visao}-${parsed.data.de}_a_${parsed.data.ate}.csv`;

    return new Response(montarCsv(dados, parsed.data.visao), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${nome}"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});
