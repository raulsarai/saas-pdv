import { withAuth } from '@/server/http/with-auth';
import { politicaDeCancelamento } from '@/server/modules/sale-cancel';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const politica = await politicaDeCancelamento(ctx);

  return Response.json(politica, { headers: { 'Cache-Control': 'no-store' } });
});
