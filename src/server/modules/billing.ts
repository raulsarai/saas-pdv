import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export type PlanoRow = {
  id: string;
  nome: string;
  preco_mensal: number;
  preco_anual_mensal: number;
  limite_operadores: number | null;
  modulos: string[];
  ordem: number;
};

export type Assinatura = {
  plano: {
    id: string;
    nome: string;
    precoMensal: number;
    precoAnualMensal: number;
    limiteOperadores: number | null;
    modulos: string[];
  };
  status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'exempt';
  trialFim: string | null;
  periodoFim: string | null;
  diasRestantes: number | null;
  regular: boolean;
  operadoresUsados: number;
  operadoresLimite: number | null;
  cancelamentoAgendado: boolean;
};

export async function getBilling(ctx: AuthContext) {
  const { data, error } = await ctx.supabase.rpc('minha_assinatura', {
    p_tenant_id: ctx.tenantId,
  });

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'getBilling', message: error.message })
    );
    throw new ApiError(500, 'BILLING_READ_FAILED', 'Não foi possível ler a assinatura.');
  }

  const { data: planos, error: planosError } = await ctx.supabase
    .from('plans')
    .select('id, nome, preco_mensal, preco_anual_mensal, limite_operadores, modulos, ordem')
    .eq('ativo', true)
    .order('ordem', { ascending: true });

  if (planosError) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'getBilling.plans', message: planosError.message })
    );
    throw new ApiError(500, 'BILLING_PLANS_FAILED', 'Não foi possível ler os planos.');
  }

  return {
    assinatura: data as Assinatura,
    planos: (planos ?? []) as PlanoRow[],
    podeGerenciar: ctx.role === 'owner',
  };
}
