import { withAuth } from '@/server/http/with-auth';
import { getBilling } from '@/server/modules/billing';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const dados = await getBilling(ctx);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});
