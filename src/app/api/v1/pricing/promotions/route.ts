import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

  const { data, error } = await ctx.supabase
    .from('promotions')
    .select('id, nome, tipo, valor, preco_minimo, teto_campanha, promotion_targets(escopo, target_id)')
    .eq('tenant_id', ctx.tenantId)
    .eq('ativa', true)
    .lte('inicio', hoje)
    .or('fim.is.null,fim.gte.' + hoje);

  if (error) {
    throw new ApiError(500, 'PROMOTIONS_READ_FAILED', 'Não foi possível ler as promoções ativas.');
  }

  const { data: vendidos } = await ctx.supabase
    .from('sale_items')
    .select('promotion_id, quantity, sales!inner(status, tenant_id)')
    .eq('sales.tenant_id', ctx.tenantId)
    .eq('sales.status', 'completed')
    .not('promotion_id', 'is', null);

  const unidadesPorPromocao = new Map<string, number>();

  (vendidos ?? []).forEach((item) => {
    const id = item.promotion_id as string;
    unidadesPorPromocao.set(id, (unidadesPorPromocao.get(id) ?? 0) + Number(item.quantity));
  });

  const promocoes = (data ?? [])
    .filter((item) => {
      const teto = Number(item.teto_campanha ?? 0);
      return teto === 0 || (unidadesPorPromocao.get(item.id) ?? 0) < teto;
    })
    .flatMap((item) =>
      (item.promotion_targets ?? [])
        .filter((alvo: { escopo: string }) => alvo.escopo === 'produto')
        .map((alvo: { target_id: string }) => ({
          id: item.id,
          nome: item.nome,
          tipo: item.tipo,
          valor: Number(item.valor),
          preco_minimo: Number(item.preco_minimo ?? 0),
          produto_id: alvo.target_id,
        })),
    );

  return Response.json({ promocoes }, { headers: { 'Cache-Control': 'no-store' } });
});
