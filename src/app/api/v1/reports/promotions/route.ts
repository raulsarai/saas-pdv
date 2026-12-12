import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export const GET = withAuth(['owner', 'manager'], async (req, ctx) => {
  const url = new URL(req.url);
  const dias = Math.min(Math.max(Number(url.searchParams.get('dias') ?? 30), 1), 365);
  const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await ctx.supabase
    .from('sale_items')
    .select('promotion_id, quantity, line_total, unit_cost, desconto_promocional, sales!inner(created_at, status, tenant_id)')
    .eq('sales.tenant_id', ctx.tenantId)
    .eq('sales.status', 'completed')
    .gte('sales.created_at', desde)
    .not('promotion_id', 'is', null);

  if (error) {
    throw new ApiError(500, 'PROMO_REPORT_FAILED', 'Não foi possível gerar o relatório de promoções.');
  }

  const { data: promocoes } = await ctx.supabase
    .from('promotions')
    .select('id, nome')
    .eq('tenant_id', ctx.tenantId);

  const nomes = new Map((promocoes ?? []).map((item) => [item.id, item.nome]));
  const mapa = new Map<
    string,
    { id: string; nome: string; unidades: number; receita: number; desconto: number; custo: number }
  >();

  (data ?? []).forEach((item) => {
    const id = item.promotion_id as string;
    const atual =
      mapa.get(id) ??
      {
        id,
        nome: nomes.get(id) ?? 'Promoção removida',
        unidades: 0,
        receita: 0,
        desconto: 0,
        custo: 0,
      };

    atual.unidades += Number(item.quantity);
    atual.receita += Number(item.line_total);
    atual.desconto += Number(item.desconto_promocional ?? 0);
    atual.custo += Number(item.unit_cost) * Number(item.quantity);

    mapa.set(id, atual);
  });

  const campanhas = [...mapa.values()]
    .map((item) => ({
      ...item,
      margem: item.receita > 0 ? ((item.receita - item.custo) / item.receita) * 100 : 0,
    }))
    .sort((a, b) => b.receita - a.receita);

  const totais = campanhas.reduce(
    (acc, item) => ({
      unidades: acc.unidades + item.unidades,
      receita: acc.receita + item.receita,
      desconto: acc.desconto + item.desconto,
      custo: acc.custo + item.custo,
    }),
    { unidades: 0, receita: 0, desconto: 0, custo: 0 },
  );

  return Response.json(
    {
      dias,
      campanhas,
      totais: {
        ...totais,
        margem:
          totais.receita > 0 ? ((totais.receita - totais.custo) / totais.receita) * 100 : 0,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
});
