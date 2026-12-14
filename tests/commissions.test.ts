import { describe, expect, it, vi } from 'vitest';
import { getCommissions, payCommissions } from '@/server/modules/commissions';
import type { AuthContext } from '@/server/http/with-auth';

type QueryResult = { data: unknown; error: null | { message: string } };

function criarChain(resultado: QueryResult) {
  const chain: Record<string, unknown> = {};
  const metodos = ['select', 'eq', 'is', 'gte', 'lte', 'order', 'limit'];

  for (const metodo of metodos) {
    chain[metodo] = vi.fn(() => chain);
  }

  chain.maybeSingle = vi.fn(async () => resultado);
  chain.then = (resolve: (value: QueryResult) => void) => resolve(resultado);

  return chain;
}

function criarCtx(
  overrides: Partial<AuthContext>,
  respostas: {
    settings?: QueryResult;
    rules?: QueryResult;
    abertas?: QueryResult;
    linhas?: QueryResult;
    pagamentos?: QueryResult;
    rpc?: ReturnType<typeof vi.fn>;
  },
) {
  let saleCommissionsCalls = 0;
  let linhasChain: Record<string, unknown> | null = null;

  const supabase = {
    from: vi.fn((tabela: string) => {
      if (tabela === 'commission_settings') {
        return criarChain(respostas.settings ?? { data: { enabled: true, base: 'net_sale', exclude_owner: true }, error: null });
      }
      if (tabela === 'commission_rules') {
        return criarChain(respostas.rules ?? { data: [], error: null });
      }
      if (tabela === 'sale_commissions') {
        saleCommissionsCalls += 1;
        if (saleCommissionsCalls === 1) {
          return criarChain(respostas.abertas ?? { data: [], error: null });
        }
        linhasChain = criarChain(respostas.linhas ?? { data: [], error: null });
        return linhasChain;
      }
      if (tabela === 'commission_payouts') {
        return criarChain(respostas.pagamentos ?? { data: [], error: null });
      }
      return criarChain({ data: [], error: null });
    }),
    rpc: respostas.rpc ?? vi.fn(async () => ({ data: [], error: null })),
  };

  const ctx: AuthContext = {
    userId: 'user-owner',
    tenantId: 'tenant-1',
    role: 'owner',
    restrictedProfessionalId: null,
    requestId: 'req-1',
    params: {},
    supabase: supabase as unknown as AuthContext['supabase'],
    ...overrides,
  };

  return { ctx, getLinhasChain: () => linhasChain };
}

describe('commissions', () => {
  it('separa profissionais sem login de vendedores de produto sem misturar saldos', async () => {
    const { ctx } = criarCtx(
      { role: 'owner' },
      {
        abertas: {
          data: [
            { seller_id: 'caixa-1', professional_id: 'prof-1', professional_name: 'Carla', amount: 40 },
            { seller_id: 'caixa-1', professional_id: 'prof-2', professional_name: 'Bia', amount: 60 },
            { seller_id: 'caixa-1', professional_id: null, professional_name: null, amount: 25 },
          ],
          error: null,
        },
        linhas: {
          data: [
            {
              id: 'l1',
              seller_id: 'caixa-1',
              professional_id: 'prof-1',
              professional_name: 'Carla',
              kind: 'sale',
              base_amount: 100,
              percent: 40,
              amount: 40,
              rule_scope: 'service',
              status: 'approved',
              created_at: '2026-12-10T12:00:00-03:00',
              sales: { receipt_number: 10 },
              sale_items: { product_name: 'Escova', quantity: 1, service_id: 'srv-1' },
            },
            {
              id: 'l2',
              seller_id: 'caixa-1',
              professional_id: null,
              professional_name: null,
              kind: 'sale',
              base_amount: 250,
              percent: 10,
              amount: 25,
              rule_scope: 'default',
              status: 'approved',
              created_at: '2026-12-10T13:00:00-03:00',
              sales: { receipt_number: 11 },
              sale_items: { product_name: 'Óleo Capilar', quantity: 1, service_id: null },
            },
          ],
          error: null,
        },
      },
    );

    const resultado = await getCommissions(ctx, '2026-12-01', '2026-12-31');

    expect(resultado.lancamentosLimitados).toBe(false);
    expect(resultado.resumo).toHaveLength(3);
    expect(resultado.resumo.find((r) => r.chave === 'professional:prof-1')?.aPagar).toBe(40);
    expect(resultado.resumo.find((r) => r.chave === 'professional:prof-2')?.aPagar).toBe(60);
    expect(resultado.resumo.find((r) => r.chave === 'seller:caixa-1')?.aPagar).toBe(25);
    expect(resultado.lancamentos[0].origem).toBe('service');
    expect(resultado.lancamentos[1].origem).toBe('product');
  });

  it('pede limit(1001) e sinaliza truncamento quando há mais de 1000 lançamentos no período', async () => {
    const linhas = Array.from({ length: 1001 }, (_, i) => ({
      id: `l-${i}`,
      seller_id: 'u1',
      professional_id: null,
      professional_name: null,
      kind: 'sale',
      base_amount: 10,
      percent: 10,
      amount: 1,
      rule_scope: 'default',
      status: 'approved',
      created_at: '2026-12-10T12:00:00-03:00',
      sales: { receipt_number: i + 1 },
      sale_items: { product_name: 'Item', quantity: 1, service_id: null },
    }));

    const { ctx, getLinhasChain } = criarCtx({ role: 'manager' }, { linhas: { data: linhas, error: null } });
    const resultado = await getCommissions(ctx, '2026-12-01', '2026-12-31');

    expect(getLinhasChain()?.limit).toHaveBeenCalledWith(1001);
    expect(resultado.lancamentosLimitados).toBe(true);
    expect(resultado.lancamentos).toHaveLength(1000);
  });

  it('chama a RPC correta ao pagar vendedor ou profissional', async () => {
    const rpc = vi.fn(async () => ({ data: 'payout-123', error: null }));
    const { ctx } = criarCtx({ role: 'owner' }, { rpc });

    await payCommissions(ctx, { vendedorId: '11111111-1111-1111-1111-111111111111', tipo: 'seller', ate: '2026-12-14' });
    expect(rpc).toHaveBeenLastCalledWith('pay_commissions', {
      p_tenant_id: 'tenant-1',
      p_seller_id: '11111111-1111-1111-1111-111111111111',
      p_until: '2026-12-14',
    });

    await payCommissions(ctx, { vendedorId: '22222222-2222-2222-2222-222222222222', tipo: 'professional', ate: '2026-12-14' });
    expect(rpc).toHaveBeenLastCalledWith('pay_professional_commissions', {
      p_tenant_id: 'tenant-1',
      p_professional_id: '22222222-2222-2222-2222-222222222222',
      p_until: '2026-12-14',
    });
  });

  it('retorna 403 quando a RPC rejeita usuário que não é proprietário', async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { message: 'Somente o proprietário paga comissões' } }));
    const { ctx } = criarCtx({ role: 'manager' }, { rpc });

    await expect(
      payCommissions(ctx, { vendedorId: '11111111-1111-1111-1111-111111111111', tipo: 'seller', ate: '2026-12-14' }),
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
  });
});
