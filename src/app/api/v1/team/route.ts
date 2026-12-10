import { withAuth } from '@/server/http/with-auth';
import { getTeam } from '@/server/modules/team';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const dados = await getTeam(ctx);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});
