import { describe, expect, it } from 'vitest';
import { calcularLucro, montarCsv, type Venda } from '@/server/modules/profit-calc';

describe('profit-calc', () => {
  it('calcula lucro real com desconto proporcional, custos embutidos e ignora comissões canceladas', () => {
    const vendas: Venda[] = [
      {
        id: 'v1',
        seller_id: 'u1',
        created_at: '2026-12-10T15:00:00-03:00',
        subtotal: 200,
        discount: 20,
        total: 180,
        sale_items: [
          {
            id: 'i1',
            product_id: 'p1',
            product_name: 'Shampoo',
            quantity: 2,
            line_total: 100,
            unit_cost: 20,
            embedded_cost_amount: 9,
            category_id: 'c1',
          },
          {
            id: 'i2',
            product_id: 'p2',
            product_name: 'Máscara',
            quantity: 1,
            line_total: 100,
            unit_cost: 30,
            embedded_cost_amount: 9,
            category_id: 'c1',
          },
        ],
        sale_commissions: [
          { sale_item_id: 'i1', amount: 9, status: 'approved' },
          { sale_item_id: 'i2', amount: 9, status: 'paid' },
          { sale_item_id: 'i2', amount: 50, status: 'canceled' },
        ],
      },
    ];

    const relatorio = calcularLucro(vendas, { c1: 'Cabelos' }, { u1: 'Ana' });

    expect(relatorio.resumo.vendas).toBe(1);
    expect(relatorio.resumo.itens).toBe(3);
    expect(relatorio.resumo.faturamento).toBe(180);
    expect(relatorio.resumo.descontos).toBe(20);
    expect(relatorio.resumo.custo).toBe(70);
    expect(relatorio.resumo.embutidos).toBe(18);
    expect(relatorio.resumo.comissoes).toBe(18);
    expect(relatorio.resumo.lucroBruto).toBe(110);
    expect(relatorio.resumo.lucroReal).toBe(74);
    expect(relatorio.produtos).toHaveLength(2);
    expect(relatorio.categorias[0].nome).toBe('Cabelos');
    expect(relatorio.vendedores[0].nome).toBe('Ana');
    expect(relatorio.dias[0].nome).toBe('10/12/2026');
  });

  it('protege contra CSV injection e formata números no padrão brasileiro', () => {
    const vendas: Venda[] = [
      {
        id: 'v2',
        seller_id: null,
        created_at: '2026-12-11T10:00:00-03:00',
        subtotal: 50,
        discount: 0,
        total: 50,
        sale_items: [
          {
            id: 'i3',
            product_id: 'p3',
            product_name: '=SUM(A1:A2);Teste',
            quantity: 1,
            line_total: 50,
            unit_cost: 10,
            embedded_cost_amount: 0,
            category_id: null,
          },
        ],
        sale_commissions: [],
      },
    ];

    const relatorio = calcularLucro(vendas, {}, {});
    const csv = montarCsv(relatorio, 'produtos');

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(`"'=SUM(A1:A2);Teste";1;1;50,00;10,00;0,00;0,00;40,00;80,00`);
    expect(csv).toContain('TOTAL;1;1;50,00;10,00;0,00;0,00;40,00;80,00');
  });
});
