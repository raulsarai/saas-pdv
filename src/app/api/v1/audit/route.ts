import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { auditQuerySchema, getAuditLogs } from '@/server/modules/audit';

export const GET = withAuth(['owner', 'manager'], async (req, ctx) => {
  const url = new URL(req.url);
  const parsed = auditQuerySchema.safeParse({
    limit: url.searchParams.get('limit') ?? undefined,
  });

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Limite inválido.');
  }

  const dados = await getAuditLogs(ctx, parsed.data.limit);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});
