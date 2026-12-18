import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { supabaseAdmin } from '@/server/admin';
import { AsaasError, cancelarAssinatura } from '@/server/asaas';
import { criarCobrancaPix, estornarCobranca } from '@/server/asaas-extra';

export type Calculo = {
  tipo: 'sem_custo' | 'arrependimento' | 'devolucao_desconto' | 'reembolso_proporcional';
  valor_cobrar: number;
  valor_reembolsar: number;
  meses_usados: number;
  desconto_mensal: number;
};

type LinhaAssinatura = {
  status: string;
  cycle: string;
  payment_method: string | null;
  gateway_customer_id: string | null;
  gateway_subscription_id: string | null;
  first_paid_at: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
};

const COLUNAS =
  'status, cycle, payment_method, gateway_customer_id, gateway_subscription_id, first_paid_at, current_period_end, cancel_at_period_end';

async function carregar(ctx: AuthContext) {
  if (ctx.role !== 'owner') {
    throw new ApiError(403, 'FORBIDDEN', 'Somente o proprietário cancela a assinatura.');
  }

  const { data, error } = await ctx.supabase.rpc('calcular_cancelamento', { p_tenant_id: ctx.tenantId });

  if (error || !data) {
    throw new ApiError(500, 'CANCEL_CALC_FAILED', 'Não foi possível calcular o cancelamento.');
  }

  const admin = supabaseAdmin();

  const { data: assinatura } = await admin
    .from('subscriptions')
    .select(COLUNAS)
    .eq('tenant_id', ctx.tenantId)
    .maybeSingle();

  if (!assinatura) {
    throw new ApiError(404, 'SUBSCRIPTION_NOT_FOUND', 'Assinatura não encontrada.');
  }

  return { calculo: data as Calculo, assinatura: assinatura as LinhaAssinatura, admin };
}

export async function previaCancelamento(ctx: AuthContext) {
  const { calculo, assinatura } = await carregar(ctx);

  return {
    calculo,
    jaSolicitado: assinatura.cancel_at_period_end || assinatura.status === 'canceled',
    periodoFim: assinatura.current_period_end,
    formaPagamento: assinatura.payment_method,
    ciclo: assinatura.cycle,
  };
}

async function cancelarNoAsaas(id: string) {
  try {
    await cancelarAssinatura(id);
  } catch (erro) {
    if (erro instanceof AsaasError && erro.status === 404) return;
    throw erro;
  }
}

export async function executarCancelamento(ctx: AuthContext, motivo: string) {
  const { calculo, assinatura, admin } = await carregar(ctx);

  if (assinatura.cancel_at_period_end || assinatura.status === 'canceled') {
    throw new ApiError(409, 'ALREADY_CANCELED', 'O cancelamento desta assinatura já foi solicitado.');
  }

  const { data: faturas } = await admin
    .from('billing_invoices')
    .select('gateway_payment_id, amount')
    .eq('tenant_id', ctx.tenantId)
    .eq('kind', 'subscription')
    .in('status', ['confirmed', 'received'])
    .order('paid_at', { ascending: true });

  const pagas = (faturas ?? []) as { gateway_payment_id: string; amount: number }[];

  let linkTaxa: string | null = null;

  try {
    if (calculo.tipo === 'arrependimento') {
      for (const fatura of pagas) await estornarCobranca(fatura.gateway_payment_id);
    }

    if (calculo.tipo === 'reembolso_proporcional' && calculo.valor_reembolsar > 0 && pagas[0]) {
      await estornarCobranca(pagas[0].gateway_payment_id, calculo.valor_reembolsar);
    }

    if (assinatura.gateway_subscription_id && assinatura.status !== 'trialing') {
      await cancelarNoAsaas(assinatura.gateway_subscription_id);
    }

    if (calculo.tipo === 'devolucao_desconto' && calculo.valor_cobrar > 0) {
      if (!assinatura.gateway_customer_id) {
        throw new ApiError(500, 'NO_CUSTOMER', 'Cliente de cobrança não encontrado.');
      }

      const vencimento = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

      const cobranca = await criarCobrancaPix({
        customer: assinatura.gateway_customer_id,
        valor: calculo.valor_cobrar,
        vencimento,
        descricao: 'LumosPDV · devolução do desconto da fidelidade',
        referenciaExterna: 'taxa:' + ctx.tenantId,
      });

      linkTaxa = cobranca.invoiceUrl ?? null;

      await admin.rpc('registrar_fatura', {
        p_tenant_id: ctx.tenantId,
        p_payment_id: cobranca.id,
        p_subscription_id: null,
        p_status: 'pending',
        p_billing_type: 'PIX',
        p_amount: calculo.valor_cobrar,
        p_due_date: cobranca.dueDate ?? vencimento,
        p_paid_at: null,
        p_invoice_url: linkTaxa,
        p_kind: 'cancellation_fee',
      });
    }
  } catch (erro) {
    if (erro instanceof ApiError) throw erro;

    if (erro instanceof AsaasError) {
      console.error(
        JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'cancel.asaas', message: erro.message })
      );
      throw new ApiError(502, 'ASAAS_FAILED', 'Não foi possível concluir o cancelamento agora. Tente de novo em instantes.');
    }

    throw erro;
  }

  if (calculo.tipo === 'arrependimento') {
    await admin
      .from('subscriptions')
      .update({ status: 'canceled', current_period_end: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('tenant_id', ctx.tenantId);
  }

  if (calculo.tipo === 'reembolso_proporcional' && assinatura.first_paid_at) {
    const fim = new Date(assinatura.first_paid_at);

    fim.setUTCMonth(fim.getUTCMonth() + calculo.meses_usados);

    await admin
      .from('subscriptions')
      .update({ status: 'canceled', current_period_end: fim.toISOString(), updated_at: new Date().toISOString() })
      .eq('tenant_id', ctx.tenantId);
  }

  const { error } = await ctx.supabase.rpc('registrar_cancelamento', {
    p_tenant_id: ctx.tenantId,
    p_motivo: motivo,
  });

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'cancel.registrar', message: error.message })
    );
  }

  return { ok: true, calculo, linkTaxa };
}
