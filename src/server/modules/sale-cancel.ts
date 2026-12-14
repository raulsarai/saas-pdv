import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

function buscarRegra(valor: unknown, chave: string, profundidade = 0): boolean | undefined {
  if (profundidade > 6 || valor === null || typeof valor !== 'object') return undefined;

  const objeto = valor as Record<string, unknown>;

  if (typeof objeto[chave] === 'boolean') return objeto[chave] as boolean;

  for (const item of Object.values(objeto)) {
    const achado = buscarRegra(item, chave, profundidade + 1);

    if (achado !== undefined) return achado;
  }

  return undefined;
}

export async function politicaDeCancelamento(ctx: AuthContext) {
  if (ctx.role === 'owner') {
    return { papel: 'owner', permitido: true, exigeSenha: false };
  }

  const { data } = await ctx.supabase
    .from('store_settings')
    .select('app_config')
    .eq('tenant_id', ctx.tenantId)
    .maybeSingle();

  const chave = ctx.role === 'manager' ? 'gerentePodeCancelarVenda' : 'funcionarioPodeCancelarVenda';
  const padrao = ctx.role === 'manager';
  const permitido = buscarRegra(data, chave) ?? padrao;

  return { papel: ctx.role, permitido, exigeSenha: true };
}

type LinhaCancelada = {
  id: string;
  receipt_number: number;
  customer_name: string | null;
  subtotal: number;
  discount: number;
  total: number;
  total_cost: number;
  created_at: string;
  canceled_at: string | null;
  canceled_by_email: string | null;
  canceled_by_role: string | null;
  cancel_reason: string | null;
  is_courtesy: boolean | null;
  sale_items: { product_name: string; variation_label: string | null; quantity: number; line_total: number }[] | null;
};

const LIMITE = 2000;

export async function listarCancelamentos(ctx: AuthContext, input: { de?: string; ate?: string }) {
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const ate = input.ate ?? hoje;
  const de =
    input.de ??
    new Date(Date.now() - 90 * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

  const inicio = new Date(`${de}T00:00:00-03:00`);
  const fim = new Date(`${ate}T23:59:59.999-03:00`);

  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime()) || inicio > fim) {
    throw new ApiError(400, 'INVALID_RANGE', 'Período inválido.');
  }

  const { data, error } = await ctx.supabase
    .from('sales')
    .select(
      'id, receipt_number, customer_name, subtotal, discount, total, total_cost, created_at, canceled_at, canceled_by_email, canceled_by_role, cancel_reason, is_courtesy, sale_items(product_name, variation_label, quantity, line_total)',
    )
    .eq('tenant_id', ctx.tenantId)
    .eq('status', 'canceled')
    .gte('canceled_at', inicio.toISOString())
    .lte('canceled_at', fim.toISOString())
    .order('canceled_at', { ascending: false })
    .limit(LIMITE);

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'listarCancelamentos', message: error.message }),
    );
    throw new ApiError(500, 'CANCELED_READ_FAILED', 'Não foi possível ler os cancelamentos.');
  }

  const vendas = ((data ?? []) as unknown as LinhaCancelada[]).map((item) => ({
    id: item.id,
    numero: Number(item.receipt_number),
    cliente: item.customer_name ?? '',
    total: Number(item.total),
    custo: Number(item.total_cost),
    cortesia: Boolean(item.is_courtesy),
    vendidaEm: item.created_at,
    canceladaEm: item.canceled_at ?? item.created_at,
    canceladaPor: item.canceled_by_email ?? '',
    papel: item.canceled_by_role ?? '',
    motivo: item.cancel_reason ?? '',
    itens: (item.sale_items ?? []).map((linha) => ({
      nome: linha.variation_label && linha.variation_label !== 'Único' ? `${linha.product_name} - ${linha.variation_label}` : linha.product_name,
      quantidade: Number(linha.quantity),
      total: Number(linha.line_total),
    })),
  }));

  return { periodo: { de, ate }, truncado: vendas.length >= LIMITE, vendas };
}

type LinhaRecente = {
  id: string;
  receipt_number: number;
  customer_name: string | null;
  subtotal: number;
  discount: number;
  total: number;
  created_at: string;
  canceled_at: string | null;
  canceled_by_email: string | null;
  canceled_by_role: string | null;
  cancel_reason: string | null;
  sale_items:
    | {
        product_name: string;
        sku: string | null;
        modality: string;
        quantity: number;
        unit_price: number;
        line_total: number;
        variation_label: string | null;
        line_no: number;
      }[]
    | null;
  sale_payments: { method: string }[] | null;
};

export async function listarCanceladasRecentes(ctx: AuthContext) {
  const desde = new Date(Date.now() - 60 * 86_400_000).toISOString();

  const { data, error } = await ctx.supabase
    .from('sales')
    .select(
      'id, receipt_number, customer_name, subtotal, discount, total, created_at, canceled_at, canceled_by_email, canceled_by_role, cancel_reason, sale_items(product_name, sku, modality, quantity, unit_price, line_total, variation_label, line_no), sale_payments(method)',
    )
    .eq('tenant_id', ctx.tenantId)
    .eq('status', 'canceled')
    .gte('created_at', desde)
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'listarCanceladasRecentes', message: error.message }),
    );
    throw new ApiError(500, 'CANCELED_READ_FAILED', 'Não foi possível ler as vendas canceladas.');
  }

  const cupons = ((data ?? []) as unknown as LinhaRecente[]).map((venda) => ({
    id: venda.id,
    numero: Number(venda.receipt_number),
    dataHora: venda.created_at,
    cliente: venda.customer_name ?? '',
    formaPagamento: venda.sale_payments?.[0]?.method ?? 'Dinheiro',
    itens: [...(venda.sale_items ?? [])]
      .sort((a, b) => a.line_no - b.line_no)
      .map((item) => {
        const rotulo = item.variation_label ?? '';

        return {
          nome: !rotulo || rotulo === 'Único' ? item.product_name : `${item.product_name} - ${rotulo}`,
          sku: item.sku ?? '',
          modalidade: item.modality,
          quantidade: Number(item.quantity),
          precoUnitario: Number(item.unit_price),
          total: Number(item.line_total),
        };
      }),
    subtotal: Number(venda.subtotal),
    desconto: Number(venda.discount),
    total: Number(venda.total),
    cancelada: true,
    cancelamento: {
      motivo: venda.cancel_reason ?? '',
      por: venda.canceled_by_email ?? '',
      papel: venda.canceled_by_role ?? '',
      em: venda.canceled_at ?? venda.created_at,
    },
  }));

  return { cupons };
}
