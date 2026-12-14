import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { getCashHistory, historySchema } from '@/server/modules/cash';

export const GET = withAuth(['owner', 'manager'], async (req, ctx) => {
  const url = new URL(req.url);
  const parsed = historySchema.safeParse({
    de: url.searchParams.get('de') ?? '',
    ate: url.searchParams.get('ate') ?? '',
  });

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Informe o período do relatório.');
  }

  const sessoes = await getCashHistory(ctx, parsed.data);

  return Response.json({ sessoes }, { headers: { 'Cache-Control': 'no-store' } });
});
