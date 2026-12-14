import { estornoDaVenda } from '@/server/modules/profit-cancel';
import type { VendaComCancelamento } from '@/server/modules/profit-cancel';
import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { arredondar, calcularLucro } from '@/server/modules/profit-calc';
import type { Nomes, Venda } from '@/server/modules/profit-calc';

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.');

export const profitQuerySchema = z.object({
  de: data,
  ate: data,
  formato: z.enum(['json', 'csv']).default('json'),
  visao: z.enum(['produtos', 'categorias', 'vendedores', 'dias']).default('produtos'),
});

const LIMITE = 5000;

export async function getProfitReport(ctx: AuthContext, input: { de: string; ate: string }) {
  const inicio = new Date(`${input.de}T00:00:00-03:00`);
  const fim = new Date(`${input.ate}T23:59:59.999-03:00`);

  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime()) || inicio > fim) {
    throw new ApiError(400, 'INVALID_RANGE', 'Período inválido.');
  }

  const [vendasResposta, categoriasResposta, equipeResposta] = await Promise.all([
    ctx.supabase
      .from('sales')
      .select(
        'id, seller_id, created_at, status, canceled_at, subtotal, total, discount, sale_items(id, product_id, product_name, quantity, line_total, unit_cost, embedded_cost_amount, category_id), sale_commissions(sale_item_id, amount, status)'
      )
      .eq('tenant_id', ctx.tenantId)
      .in('status', ['completed', 'canceled'])
      .gte('created_at', inicio.toISOString())
      .lte('created_at', fim.toISOString())
      .order('created_at', { ascending: true })
      .limit(LIMITE),
    ctx.supabase.from('categories').select('id, name').eq('tenant_id', ctx.tenantId),
    ctx.supabase.rpc('list_team_members', { p_tenant_id: ctx.tenantId }),
  ]);

  if (vendasResposta.error) {
    console.error(
      JSON.stringify({
        level: 'ERROR',
        requestId: ctx.requestId,
        where: 'getProfitReport',
        message: vendasResposta.error.message,
      })
    );
    throw new ApiError(500, 'PROFIT_REPORT_FAILED', 'Não foi possível gerar o relatório de lucro.');
  }

  const categorias: Nomes = {};

  for (const linha of (categoriasResposta.data ?? []) as { id: string; name: string }[]) {
    categorias[linha.id] = linha.name;
  }

  const vendedores: Nomes = {};

  for (const membro of (equipeResposta.data ?? []) as { user_id: string; email: string }[]) {
    vendedores[membro.user_id] = membro.email;
  }

  const vendas = (vendasResposta.data ?? []) as unknown as Venda[];
  const { data: canceladasResposta } = await ctx.supabase
    .from('sales')
    .select('id, seller_id, created_at, status, canceled_at, subtotal, total, discount, sale_items(id, product_id, product_name, quantity, line_total, unit_cost, embedded_cost_amount, category_id), sale_commissions(sale_item_id, amount, status)')
    .eq('tenant_id', ctx.tenantId)
    .eq('status', 'canceled')
    .gte('canceled_at', inicio.toISOString())
    .lte('canceled_at', fim.toISOString())
    .limit(LIMITE);

  const estornos = ((canceladasResposta ?? []) as unknown as VendaComCancelamento[]).map(estornoDaVenda);
  const relatorio = calcularLucro([...vendas, ...estornos], categorias, vendedores);

  relatorio.resumo.vendas = vendas.length;
  relatorio.resumo.ticketMedio =
    vendas.length > 0 ? Math.round((relatorio.resumo.faturamento / vendas.length) * 100) / 100 : 0;

  const { data: perdasLinhas } = await ctx.supabase
    .from('stock_losses')
    .select('total_cost')
    .eq('tenant_id', ctx.tenantId)
    .gte('created_at', inicio.toISOString())
    .lte('created_at', fim.toISOString())
    .limit(5000);

  const perdasCusto = arredondar(
    ((perdasLinhas ?? []) as { total_cost: number }[]).reduce((soma, item) => soma + Number(item.total_cost), 0),
  );

  return {
    periodo: { de: input.de, ate: input.ate },
    truncado: vendas.length >= LIMITE,
    ...relatorio,
    perdas: {
      custo: perdasCusto,
      lucroRealAposPerdas: arredondar(relatorio.resumo.lucroReal - perdasCusto),
    },
  };
}
