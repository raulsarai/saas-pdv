import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { adminClient } from '@/server/supabase-admin';

// ---------- Pedido público ----------

export class PedidoErro extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const pedidoPublicoSchema = z.object({
  customerName: z.string().trim().min(2, 'Informe seu nome.').max(120),
  customerPhone: z
    .string()
    .trim()
    .max(30)
    .refine((valor) => {
      const digitos = valor.replace(/\D/g, '');

      return digitos.length >= 10 && digitos.length <= 13;
    }, 'Informe o WhatsApp com DDD.'),
  notes: z.string().trim().max(500).default(''),
  fulfillment: z.enum(['pickup', 'delivery']).default('pickup'),
  items: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1, 'Adicione ao menos um item.')
    .max(30),
  website: z.string().max(200).optional(),
});

export async function criarPedidoPublico(slug: string, input: z.infer<typeof pedidoPublicoSchema>) {
  const admin = adminClient();

  if (!admin) throw new Error('Servidor sem chave de serviço configurada.');

  const { data: cfg } = await admin
    .from('catalog_settings')
    .select('tenant_id')
    .eq('public_slug', slug.toLowerCase())
    .eq('enabled', true)
    .maybeSingle();

  if (!cfg) throw new PedidoErro(404, 'Catálogo indisponível.');

  const { data, error } = await admin.rpc('create_catalog_order', {
    p_tenant_id: (cfg as { tenant_id: string }).tenant_id,
    p_customer_name: input.customerName,
    p_customer_phone: input.customerPhone.replace(/\D/g, ''),
    p_notes: input.notes,
    p_fulfillment: input.fulfillment,
    p_items: input.items.map((item) => ({ variant_id: item.variantId, quantity: item.quantity })),
  });

  if (error) {
    const mensagem = error.message ?? '';

    if (mensagem.includes('Estoque insuficiente')) throw new PedidoErro(409, mensagem);
    if (mensagem.includes('Produto indisponível')) throw new PedidoErro(409, 'Um dos produtos não está mais disponível. Atualize a página.');
    if (mensagem.includes('em pausa')) throw new PedidoErro(409, 'O catálogo está em pausa no momento.');
    if (mensagem.includes('indisponíveis')) throw new PedidoErro(404, 'Este catálogo não está recebendo pedidos.');

    console.error(JSON.stringify({ level: 'ERROR', where: 'criarPedidoPublico', message: mensagem }));
    throw new PedidoErro(500, 'Não foi possível enviar o pedido.');
  }

  return data as { id: string; number: number; token: string; total: number };
}

// ---------- Gestão (painel e PDV) ----------

export type StatusPedido = 'new' | 'confirmed' | 'ready' | 'billed' | 'canceled';

type LinhaPedido = {
  id: string;
  order_number: number;
  status: StatusPedido;
  customer_name: string;
  customer_phone: string;
  notes: string;
  fulfillment: 'pickup' | 'delivery';
  modality: 'varejo' | 'atacado';
  total: number;
  sale_id: string | null;
  canceled_reason: string | null;
  created_at: string;
  billed_at: string | null;
  canceled_at: string | null;
  catalog_order_items:
    | {
        id: string;
        product_id: string | null;
        variant_id: string | null;
        product_name: string;
        variation_label: string;
        quantity: number;
        unit_price: number;
        line_no: number;
      }[]
    | null;
};

const SELECT_PEDIDO =
  'id, order_number, status, customer_name, customer_phone, notes, fulfillment, modality, total, sale_id, canceled_reason, created_at, billed_at, canceled_at, catalog_order_items(id, product_id, variant_id, product_name, variation_label, quantity, unit_price, line_no)';

function mapear(linha: LinhaPedido) {
  return {
    id: linha.id,
    numero: Number(linha.order_number),
    status: linha.status,
    customerName: linha.customer_name,
    customerPhone: linha.customer_phone,
    notes: linha.notes,
    fulfillment: linha.fulfillment,
    modality: linha.modality,
    total: Number(linha.total),
    saleId: linha.sale_id,
    canceledReason: linha.canceled_reason,
    createdAt: linha.created_at,
    billedAt: linha.billed_at,
    canceledAt: linha.canceled_at,
    itens: [...(linha.catalog_order_items ?? [])]
      .sort((a, b) => a.line_no - b.line_no)
      .map((item) => ({
        id: item.id,
        productId: item.product_id,
        variantId: item.variant_id,
        nome: item.product_name,
        variacao: item.variation_label,
        quantidade: item.quantity,
        preco: Number(item.unit_price),
      })),
  };
}

export type PedidoCatalogo = ReturnType<typeof mapear>;

function falha(onde: string, mensagem: string, error: { message: string }) {
  console.error(JSON.stringify({ level: 'ERROR', where: onde, message: error.message }));

  return new ApiError(500, 'CATALOG_ORDER_FAILED', mensagem);
}

export async function listarPedidos(ctx: AuthContext, filtro: string) {
  let consulta = ctx.supabase
    .from('catalog_orders')
    .select(SELECT_PEDIDO)
    .eq('tenant_id', ctx.tenantId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (filtro === 'abertos') consulta = consulta.in('status', ['new', 'confirmed', 'ready']);
  else if (['new', 'confirmed', 'ready', 'billed', 'canceled'].includes(filtro)) consulta = consulta.eq('status', filtro);

  const { data, error } = await consulta;

  if (error) throw falha('listarPedidos', 'Não foi possível ler os pedidos.', error);

  return { pedidos: ((data ?? []) as unknown as LinhaPedido[]).map(mapear) };
}

export async function resumoPedidos(ctx: AuthContext) {
  const { data, error } = await ctx.supabase
    .from('catalog_orders')
    .select('status')
    .eq('tenant_id', ctx.tenantId)
    .in('status', ['new', 'confirmed', 'ready'])
    .limit(1000);

  if (error) throw falha('resumoPedidos', 'Não foi possível ler os pedidos.', error);

  const linhas = (data ?? []) as { status: StatusPedido }[];

  return {
    novos: linhas.filter((item) => item.status === 'new').length,
    confirmados: linhas.filter((item) => item.status === 'confirmed').length,
    prontos: linhas.filter((item) => item.status === 'ready').length,
    abertos: linhas.length,
  };
}

export const statusSchema = z.object({
  status: z.enum(['confirmed', 'ready', 'canceled']),
  reason: z.string().trim().max(300).default(''),
});

async function buscarPedido(ctx: AuthContext, id: string) {
  const { data, error } = await ctx.supabase
    .from('catalog_orders')
    .select(SELECT_PEDIDO)
    .eq('id', id)
    .eq('tenant_id', ctx.tenantId)
    .maybeSingle();

  if (error) throw falha('buscarPedido', 'Não foi possível ler o pedido.', error);
  if (!data) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Pedido não encontrado.');

  return data as unknown as LinhaPedido;
}

export async function atualizarStatusPedido(ctx: AuthContext, id: string, input: z.infer<typeof statusSchema>) {
  const atual = await buscarPedido(ctx, id);

  if (atual.status === 'billed' || atual.status === 'canceled') {
    throw new ApiError(409, 'ORDER_CLOSED', 'Este pedido já foi encerrado.');
  }

  if (input.status === 'canceled' && input.reason.length < 3) {
    throw new ApiError(422, 'REASON_REQUIRED', 'Informe o motivo do cancelamento.');
  }

  const alteracao =
    input.status === 'canceled'
      ? { status: 'canceled', canceled_reason: input.reason, canceled_at: new Date().toISOString() }
      : { status: input.status };

  const { error } = await ctx.supabase.from('catalog_orders').update(alteracao).eq('id', id).eq('tenant_id', ctx.tenantId);

  if (error) throw falha('atualizarStatusPedido', 'Não foi possível atualizar o pedido.', error);
}

export const vendaSchema = z.object({ saleId: z.string().uuid() });

export async function vincularVenda(ctx: AuthContext, id: string, saleId: string) {
  const pedido = await buscarPedido(ctx, id);

  if (pedido.status === 'billed') throw new ApiError(409, 'ORDER_CLOSED', 'Este pedido já foi faturado.');
  if (pedido.status === 'canceled') throw new ApiError(409, 'ORDER_CLOSED', 'Este pedido foi cancelado.');

  const { data: venda, error } = await ctx.supabase
    .from('sales')
    .select('id, status, created_at, sale_items(variant_id)')
    .eq('id', saleId)
    .eq('tenant_id', ctx.tenantId)
    .maybeSingle();

  if (error) throw falha('vincularVenda', 'Não foi possível ler a venda.', error);

  const linha = venda as { id: string; status: string; created_at: string; sale_items: { variant_id: string | null }[] | null } | null;

  if (!linha || linha.status !== 'completed') {
    throw new ApiError(422, 'SALE_INVALID', 'A venda não está concluída.');
  }

  if (new Date(linha.created_at).getTime() < new Date(pedido.created_at).getTime()) {
    throw new ApiError(422, 'SALE_INVALID', 'A venda é anterior ao pedido.');
  }

  const variantesDaVenda = new Set((linha.sale_items ?? []).map((item) => item.variant_id).filter(Boolean));
  const confere = (pedido.catalog_order_items ?? []).some((item) => item.variant_id && variantesDaVenda.has(item.variant_id));

  if (!confere) throw new ApiError(422, 'SALE_MISMATCH', 'A venda não contém os produtos do pedido.');

  const { error: erroAtualizacao } = await ctx.supabase
    .from('catalog_orders')
    .update({ status: 'billed', sale_id: saleId, billed_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', ctx.tenantId);

  if (erroAtualizacao) {
    if (erroAtualizacao.code === '23505') {
      throw new ApiError(409, 'SALE_LINKED', 'Esta venda já está ligada a outro pedido.');
    }

    throw falha('vincularVenda', 'Não foi possível ligar o pedido à venda.', erroAtualizacao);
  }
}
