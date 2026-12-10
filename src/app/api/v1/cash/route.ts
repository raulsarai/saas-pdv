import { withAuth } from '@/server/http/with-auth';
import { getCash } from '@/server/modules/cash';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const dados = await getCash(ctx);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});
