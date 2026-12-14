import type { Venda } from '@/server/modules/profit-calc';

export type VendaComCancelamento = Venda & { status?: string; canceled_at?: string | null };

// Estorno contábil: lança a venda cancelada com sinal invertido na data do cancelamento
export function estornoDaVenda(venda: VendaComCancelamento): Venda {
  return {
    id: venda.id,
    seller_id: venda.seller_id,
    created_at: venda.canceled_at ?? venda.created_at,
    subtotal: -Number(venda.subtotal),
    total: -Number(venda.total),
    discount: -Number(venda.discount),
    sale_items: (venda.sale_items ?? []).map((item) => ({
      ...item,
      quantity: -Number(item.quantity),
      line_total: -Number(item.line_total),
      embedded_cost_amount: -Number(item.embedded_cost_amount),
    })),
    sale_commissions: [],
  };
}
