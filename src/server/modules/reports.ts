import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export const reportQuerySchema = z.object({
  de: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inicial inválida.'),
  ate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data final inválida.'),
});

type ItemRow = {
  product_name: string;
  quantity: number;
  line_total: number;
  unit_cost: number;
};

type SaleRow = {
  id: string;
  total: number;
  discount: number;
  created_at: string;
  sale_items: ItemRow[] | null;
  sale_payments: { method: string; amount: number }[] | null;
};

export async function getReport(ctx: AuthContext, input: z.infer<typeof reportQuerySchema>) {
  const inicio = new Date(`${input.de}T00:00:00-03:00`);
  const fim = new Date(`${input.ate}T23:59:59.999-03:00`);

  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime()) || inicio > fim) {
    throw new ApiError(400, 'INVALID_RANGE', 'Período inválido.');
  }

  const { data, error } = await ctx.supabase
    .from('sales')
    .select(
      'id, total, discount, created_at, sale_items(product_name, quantity, line_total, unit_cost), sale_payments(method, amount)'
    )
    .eq('tenant_id', ctx.tenantId)
    .eq('status', 'completed')
    .gte('created_at', inicio.toISOString())
    .lte('created_at', fim.toISOString())
    .order('created_at', { ascending: true })
    .limit(5000);

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'getReport', message: error.message })
    );
    throw new ApiError(500, 'REPORT_FAILED', 'Não foi possível gerar o relatório.');
  }

  const vendas = (data ?? []) as unknown as SaleRow[];

  const faturamento = vendas.reduce((soma, venda) => soma + Number(venda.total), 0);
  const descontos = vendas.reduce((soma, venda) => soma + Number(venda.discount), 0);
  const itens = vendas.reduce(
    (soma, venda) => soma + (venda.sale_items ?? []).reduce((acc, item) => acc + item.quantity, 0),
    0
  );
  const custo = vendas.reduce(
    (soma, venda) =>
      soma +
      (venda.sale_items ?? []).reduce((acc, item) => acc + item.quantity * Number(item.unit_cost), 0),
    0
  );

  const porProduto = new Map<string, { quantidade: number; receita: number }>();
  const porPagamento = new Map<string, number>();
  const porDia = new Map<string, { total: number; vendas: number }>();

  for (const venda of vendas) {
    const dia = new Date(venda.created_at).toLocaleDateString('en-CA', {
      timeZone: 'America/Sao_Paulo',
    });
    const atual = porDia.get(dia) ?? { total: 0, vendas: 0 };

    porDia.set(dia, { total: atual.total + Number(venda.total), vendas: atual.vendas + 1 });

    for (const item of venda.sale_items ?? []) {
      const registro = porProduto.get(item.product_name) ?? { quantidade: 0, receita: 0 };

      porProduto.set(item.product_name, {
        quantidade: registro.quantidade + item.quantity,
        receita: registro.receita + Number(item.line_total),
      });
    }

    for (const pagamento of venda.sale_payments ?? []) {
      porPagamento.set(
        pagamento.method,
        (porPagamento.get(pagamento.method) ?? 0) + Number(pagamento.amount)
      );
    }
  }

  return {
    periodo: { de: input.de, ate: input.ate },
    resumo: {
      vendas: vendas.length,
      faturamento,
      descontos,
      itens,
      ticketMedio: vendas.length > 0 ? faturamento / vendas.length : 0,
      custo,
      lucroBruto: faturamento - custo,
      margem: faturamento > 0 ? ((faturamento - custo) / faturamento) * 100 : 0,
    },
    porPagamento: [...porPagamento.entries()]
      .map(([forma, valor]) => ({ forma, valor }))
      .sort((a, b) => b.valor - a.valor),
    porDia: [...porDia.entries()]
      .map(([dia, dados]) => ({ dia, ...dados }))
      .sort((a, b) => a.dia.localeCompare(b.dia)),
    topProdutos: [...porProduto.entries()]
      .map(([nome, dados]) => ({ nome, ...dados }))
      .sort((a, b) => b.receita - a.receita)
      .slice(0, 15),
  };
}
