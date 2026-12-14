import { withAuth } from '@/server/http/with-auth';
import { listarPedidos, resumoPedidos } from '@/server/modules/catalog-orders';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const url = new URL(req.url);

  if (url.searchParams.get('resumo') === '1') {
    return Response.json(await resumoPedidos(ctx), { headers: { 'Cache-Control': 'no-store' } });
  }

  const dados = await listarPedidos(ctx, url.searchParams.get('status') ?? 'abertos');

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});
