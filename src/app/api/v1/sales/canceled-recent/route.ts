import { withAuth } from '@/server/http/with-auth';
import { listarCanceladasRecentes } from '@/server/modules/sale-cancel';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const dados = await listarCanceladasRecentes(ctx);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});
