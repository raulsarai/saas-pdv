import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.');

const regraSchema = z.object({
  id: z.string().uuid(),
  escopo: z.enum(['default', 'seller', 'category', 'product']),
  escopoId: z.string().uuid().nullable(),
  percentual: z.number().min(0).max(100),
  ativo: z.boolean().default(true),
});

export const commissionConfigSchema = z
  .object({
    config: z.object({
      enabled: z.boolean(),
      base: z.enum(['net_sale', 'profit']),
      excluirDono: z.boolean(),
    }),
    regras: z.array(regraSchema).max(2000),
  })
  .superRefine((dados, contexto) => {
    const chaves = new Set<string>();

    for (const regra of dados.regras) {
      if (regra.escopo === 'default' && regra.escopoId !== null) {
        contexto.addIssue({ code: 'custom', message: 'A regra padrão não tem alvo.' });
      }

      if (regra.escopo !== 'default' && regra.escopoId === null) {
        contexto.addIssue({ code: 'custom', message: 'Escolha o alvo de cada regra.' });
      }

      const chave = `${regra.escopo}:${regra.escopoId ?? ''}`;

      if (chaves.has(chave)) {
        contexto.addIssue({ code: 'custom', message: 'Existem regras repetidas para o mesmo alvo.' });
      }

      chaves.add(chave);
    }
  });

export const payCommissionSchema = z.object({
  vendedorId: z.string().uuid(),
  tipo: z.enum(['seller', 'professional']).default('seller'),
  ate: data,
});

export const periodSchema = z.object({ de: data, ate: data });

type SettingsRow = { enabled: boolean; base: 'net_sale' | 'profit'; exclude_owner: boolean };

type RuleRow = {
  id: string;
  scope: 'default' | 'seller' | 'category' | 'product';
  scope_id: string | null;
  percent: number;
  active: boolean;
};

type EmbutidoVenda = { receipt_number: number } | { receipt_number: number }[] | null;
type EmbutidoItem =
  | { product_name: string; quantity: number; service_id: string | null }
  | { product_name: string; quantity: number; service_id: string | null }[]
  | null;

type LinhaRow = {
  id: string;
  seller_id: string;
  professional_id: string | null;
  professional_name: string | null;
  kind: 'sale' | 'reversal';
  base_amount: number;
  percent: number;
  amount: number;
  rule_scope: string | null;
  status: 'approved' | 'paid' | 'canceled';
  created_at: string;
  sales: EmbutidoVenda;
  sale_items: EmbutidoItem;
};

type AbertaRow = {
  seller_id: string;
  professional_id: string | null;
  professional_name: string | null;
  amount: number;
};

type PagamentoRow = {
  id: string;
  seller_id: string | null;
  professional_id: string | null;
  professional_name: string | null;
  until_date: string;
  total: number;
  paid_at: string;
};

function primeiro<T>(valor: T | T[] | null): T | null {
  if (Array.isArray(valor)) return valor[0] ?? null;
  return valor;
}

function arredondar(valor: number) {
  return Math.round(valor * 100) / 100;
}

export function hojeSaoPaulo() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

export async function getCommissions(ctx: AuthContext, de: string, ate: string) {
  const admin = ctx.role === 'owner' || ctx.role === 'manager';

  const [config, regras, abertas, linhas, pagamentos, equipe] = await Promise.all([
    ctx.supabase
      .from('commission_settings')
      .select('enabled, base, exclude_owner')
      .eq('tenant_id', ctx.tenantId)
      .maybeSingle(),
    admin
      ? ctx.supabase
          .from('commission_rules')
          .select('id, scope, scope_id, percent, active')
          .eq('tenant_id', ctx.tenantId)
          .order('created_at', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    ctx.supabase
      .from('sale_commissions')
      .select('seller_id, professional_id, professional_name, amount')
      .eq('tenant_id', ctx.tenantId)
      .eq('status', 'approved')
      .is('payout_id', null)
      .limit(20000),
    ctx.supabase
      .from('sale_commissions')
      .select(
        'id, seller_id, professional_id, professional_name, kind, base_amount, percent, amount, rule_scope, status, created_at, sales(receipt_number), sale_items(product_name, quantity, service_id)'
      )
      .eq('tenant_id', ctx.tenantId)
      .gte('created_at', `${de}T00:00:00-03:00`)
      .lte('created_at', `${ate}T23:59:59.999-03:00`)
      .order('created_at', { ascending: false })
      .limit(1001),
    ctx.supabase
      .from('commission_payouts')
      .select('id, seller_id, professional_id, professional_name, until_date, total, paid_at')
      .eq('tenant_id', ctx.tenantId)
      .order('paid_at', { ascending: false })
      .limit(50),
    admin
      ? ctx.supabase.rpc('list_team_members', { p_tenant_id: ctx.tenantId })
      : Promise.resolve({ data: [], error: null }),
  ]);

  const falha = [config, regras, abertas, linhas, pagamentos].find((item) => item.error);

  if (falha?.error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'getCommissions', message: falha.error.message })
    );
    throw new ApiError(500, 'COMMISSIONS_READ_FAILED', 'Não foi possível ler as comissões.');
  }

  const ajustes = (config.data as SettingsRow | null) ?? {
    enabled: false,
    base: 'net_sale' as const,
    exclude_owner: true,
  };

  const aPagarPorChave = new Map<string, number>();
  const metaPorChave = new Map<string, { tipo: 'seller' | 'professional'; id: string; nome: string | null }>();

  for (const linha of (abertas.data ?? []) as AbertaRow[]) {
    const tipo: 'seller' | 'professional' = linha.professional_id ? 'professional' : 'seller';
    const id = linha.professional_id ?? linha.seller_id;
    const chave = `${tipo}:${id}`;

    aPagarPorChave.set(chave, (aPagarPorChave.get(chave) ?? 0) + Number(linha.amount));

    if (!metaPorChave.has(chave)) {
      metaPorChave.set(chave, { tipo, id, nome: linha.professional_name ?? null });
    }
  }

  const linhasBrutas = (linhas.data ?? []) as unknown as LinhaRow[];
  const lancamentosLimitados = linhasBrutas.length > 1000;
  const lancamentos = linhasBrutas.slice(0, 1000).map((linha) => {
    const venda = primeiro(linha.sales);
    const item = primeiro(linha.sale_items);
    const tipoBeneficiario: 'seller' | 'professional' = linha.professional_id ? 'professional' : 'seller';
    const beneficiarioId = linha.professional_id ?? linha.seller_id;
    const chave = `${tipoBeneficiario}:${beneficiarioId}`;

    if (!metaPorChave.has(chave)) {
      metaPorChave.set(chave, {
        tipo: tipoBeneficiario,
        id: beneficiarioId,
        nome: linha.professional_name ?? null,
      });
    }

    const origem: 'service' | 'product' =
      linha.rule_scope === 'service' || Boolean(item?.service_id) || Boolean(linha.professional_id)
        ? 'service'
        : 'product';

    return {
      id: linha.id,
      vendedorId: linha.seller_id,
      beneficiarioId,
      beneficiarioTipo: tipoBeneficiario,
      beneficiarioNome: linha.professional_name ?? null,
      origem,
      tipo: linha.kind,
      vendaNumero: venda ? Number(venda.receipt_number) : 0,
      produto: item?.product_name ?? '—',
      quantidade: item?.quantity ?? 0,
      base: Number(linha.base_amount),
      percentual: Number(linha.percent),
      valor: Number(linha.amount),
      escopo: linha.rule_scope ?? '',
      status: linha.status,
      data: linha.created_at,
    };
  });

  const resumo = [...metaPorChave.entries()].map(([chave, meta]) => {
    const doBeneficiario = lancamentos.filter(
      (linha) => linha.beneficiarioTipo === meta.tipo && linha.beneficiarioId === meta.id
    );

    return {
      chave,
      vendedorId: meta.id,
      beneficiarioId: meta.id,
      beneficiarioTipo: meta.tipo,
      beneficiarioNome: meta.nome,
      aPagar: arredondar(aPagarPorChave.get(chave) ?? 0),
      periodo: arredondar(
        doBeneficiario.filter((linha) => linha.status !== 'canceled').reduce((soma, linha) => soma + linha.valor, 0)
      ),
      pago: arredondar(
        doBeneficiario.filter((linha) => linha.status === 'paid').reduce((soma, linha) => soma + linha.valor, 0)
      ),
    };
  });

  return {
    papel: ctx.role,
    usuarioId: ctx.userId,
    profissionalRestritoId: ctx.restrictedProfessionalId,
    periodo: { de, ate },
    config: { enabled: ajustes.enabled, base: ajustes.base, excluirDono: ajustes.exclude_owner },
    regras: ((regras.data ?? []) as RuleRow[]).map((regra) => ({
      id: regra.id,
      escopo: regra.scope,
      escopoId: regra.scope_id,
      percentual: Number(regra.percent),
      ativo: regra.active,
    })),
    vendedores: ((equipe.data ?? []) as { user_id: string; email: string }[]).map((membro) => ({
      userId: membro.user_id,
      email: membro.email,
    })),
    resumo,
    lancamentos,
    lancamentosLimitados,
    pagamentos: ((pagamentos.data ?? []) as PagamentoRow[]).map((pagamento) => ({
      id: pagamento.id,
      vendedorId: pagamento.seller_id,
      professionalId: pagamento.professional_id,
      professionalName: pagamento.professional_name,
      ate: pagamento.until_date,
      total: Number(pagamento.total),
      pagoEm: pagamento.paid_at,
    })),
  };
}

export async function saveCommissionConfig(
  ctx: AuthContext,
  input: z.infer<typeof commissionConfigSchema>
) {
  const { error } = await ctx.supabase.rpc('save_commission_config', {
    p_tenant_id: ctx.tenantId,
    p_settings: input.config,
    p_rules: input.regras,
  });

  if (error) {
    if (error.message.includes('proprietário')) {
      throw new ApiError(403, 'FORBIDDEN', 'Somente o proprietário altera as regras de comissão.');
    }

    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'saveCommissionConfig', message: error.message })
    );
    throw new ApiError(400, 'COMMISSION_CONFIG_FAILED', error.message);
  }
}

export async function payCommissions(ctx: AuthContext, input: z.infer<typeof payCommissionSchema>) {
  const rpcName = input.tipo === 'professional' ? 'pay_professional_commissions' : 'pay_commissions';
  const rpcArgs =
    input.tipo === 'professional'
      ? {
          p_tenant_id: ctx.tenantId,
          p_professional_id: input.vendedorId,
          p_until: input.ate,
        }
      : {
          p_tenant_id: ctx.tenantId,
          p_seller_id: input.vendedorId,
          p_until: input.ate,
        };

  const { data: payoutId, error } = await ctx.supabase.rpc(rpcName, rpcArgs);

  if (error) {
    if (error.message.includes('proprietário')) {
      throw new ApiError(403, 'FORBIDDEN', 'Somente o proprietário paga comissões.');
    }

    if (error.message.includes('Nada a pagar')) {
      throw new ApiError(422, 'NOTHING_TO_PAY', 'Não há saldo positivo para pagar a este beneficiário.');
    }

    throw new ApiError(400, 'COMMISSION_PAY_FAILED', error.message);
  }

  return { payoutId: payoutId as string };
}
