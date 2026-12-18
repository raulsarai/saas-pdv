import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { planoDoTenant } from '@/server/modules/plan-guard';

export type RelatorioAvancado = {
  plano: string;
  periodo: { dias: number; inicio: string; fim: string };
  resumo: {
    faturamento: number;
    vendas: number;
    ticketMedio: number;
    cmv: number;
    cmvPct: number;
    lucroBruto: number;
    margemPct: number;
    perdas: number;
    comissoes: number;
  };
  comparativo: {
    faturamentoAnterior: number;
    variacaoPct: number;
    vendasAnterior: number;
    ticketAnterior: number;
  };
  curvaAbc: {
    nome: string;
    quantidade: number;
    faturamento: number;
    participacaoPct: number;
    acumuladoPct: number;
    classe: 'A' | 'B' | 'C';
  }[];
};

function inicioEmDias(dias: number) {
  const data = new Date();
  data.setDate(data.getDate() - dias);
  return data.toISOString();
}

export async function relatorioAvancado(ctx: AuthContext, dias: number): Promise<RelatorioAvancado> {
  const plano = await planoDoTenant(ctx.tenantId);

  if (plano === 'essencial') {
    throw new ApiError(403, 'PLAN_REQUIRED', 'Relatórios avançados exigem o plano Pro.');
  }

  const inicio = inicioEmDias(dias);
  const inicioAnterior = inicioEmDias(dias * 2);
  const fim = new Date().toISOString();

  const { data: vendas, error } = await ctx.supabase
    .from('sales')
    .select('id, total, total_cost, created_at, status')
    .eq('tenant_id', ctx.tenantId)
    .gte('created_at', inicioAnterior)
    .order('created_at', { ascending: false })
    .limit(5000);

  if (error) {
    throw new ApiError(500, 'REPORT_FAILED', 'Não foi possível ler as vendas.');
  }

  const concluidas = (vendas ?? []).filter((item) => item.status !== 'canceled');
  const atuais = concluidas.filter((item) => item.created_at >= inicio);
  const anteriores = concluidas.filter(
    (item) => item.created_at >= inicioAnterior && item.created_at < inicio,
  );

  const soma = (lista: typeof atuais, campo: 'total' | 'total_cost') =>
    lista.reduce((acc, item) => acc + Number(item[campo] ?? 0), 0);

  const faturamento = soma(atuais, 'total');
  const custo = soma(atuais, 'total_cost');
  const faturamentoAnterior = soma(anteriores, 'total');
  const vendasQuantidade = atuais.length;

  const ids = atuais.map((item) => item.id);
  const { data: itens } = ids.length
    ? await ctx.supabase
        .from('sale_items')
        .select('product_name, quantity, line_total')
        .eq('tenant_id', ctx.tenantId)
        .in('sale_id', ids)
        .limit(10000)
    : { data: [] };

  const porProduto = new Map<string, { quantidade: number; faturamento: number }>();

  for (const item of itens ?? []) {
    const atual = porProduto.get(item.product_name) ?? { quantidade: 0, faturamento: 0 };
    atual.quantidade += Number(item.quantity ?? 0);
    atual.faturamento += Number(item.line_total ?? 0);
    porProduto.set(item.product_name, atual);
  }

  const totalItens = [...porProduto.values()].reduce((acc, item) => acc + item.faturamento, 0);
  let acumulado = 0;

  const curvaAbc = [...porProduto.entries()]
    .map(([nome, item]) => ({ nome, ...item }))
    .sort((a, b) => b.faturamento - a.faturamento)
    .map((item) => {
      const participacaoPct = totalItens > 0 ? (item.faturamento / totalItens) * 100 : 0;
      acumulado += participacaoPct;

      return {
        ...item,
        participacaoPct: Number(participacaoPct.toFixed(2)),
        acumuladoPct: Number(acumulado.toFixed(2)),
        classe: (acumulado <= 80 ? 'A' : acumulado <= 95 ? 'B' : 'C') as 'A' | 'B' | 'C',
      };
    })
    .slice(0, 100);

  const { data: perdas } = await ctx.supabase
    .from('stock_losses')
    .select('quantity, unit_cost')
    .eq('tenant_id', ctx.tenantId)
    .gte('created_at', inicio)
    .limit(5000);

  const totalPerdas = (perdas ?? []).reduce(
    (acc, item) => acc + Number(item.quantity ?? 0) * Number(item.unit_cost ?? 0),
    0,
  );

  const { data: comissoes } = await ctx.supabase
    .from('sale_commissions')
    .select('amount')
    .eq('tenant_id', ctx.tenantId)
    .gte('created_at', inicio)
    .limit(5000);

  const totalComissoes = (comissoes ?? []).reduce((acc, item) => acc + Number(item.amount ?? 0), 0);
  const lucroBruto = faturamento - custo;
  const variacaoPct =
    faturamentoAnterior > 0
      ? ((faturamento - faturamentoAnterior) / faturamentoAnterior) * 100
      : faturamento > 0
        ? 100
        : 0;

  return {
    plano,
    periodo: { dias, inicio, fim },
    resumo: {
      faturamento: Number(faturamento.toFixed(2)),
      vendas: vendasQuantidade,
      ticketMedio: Number((vendasQuantidade ? faturamento / vendasQuantidade : 0).toFixed(2)),
      cmv: Number(custo.toFixed(2)),
      cmvPct: Number((faturamento > 0 ? (custo / faturamento) * 100 : 0).toFixed(2)),
      lucroBruto: Number(lucroBruto.toFixed(2)),
      margemPct: Number((faturamento > 0 ? (lucroBruto / faturamento) * 100 : 0).toFixed(2)),
      perdas: Number(totalPerdas.toFixed(2)),
      comissoes: Number(totalComissoes.toFixed(2)),
    },
    comparativo: {
      faturamentoAnterior: Number(faturamentoAnterior.toFixed(2)),
      variacaoPct: Number(variacaoPct.toFixed(2)),
      vendasAnterior: anteriores.length,
      ticketAnterior: Number(
        (anteriores.length ? faturamentoAnterior / anteriores.length : 0).toFixed(2),
      ),
    },
    curvaAbc,
  };
}
