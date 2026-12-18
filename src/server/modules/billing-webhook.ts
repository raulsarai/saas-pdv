import { createClient } from '@supabase/supabase-js';

type PagamentoAsaas = {
  id: string;
  subscription?: string | null;
  externalReference?: string | null;
  dueDate?: string;
  status?: string;
  value?: number;
  billingType?: string;
  invoiceUrl?: string | null;
  paymentDate?: string | null;
  confirmedDate?: string | null;
  clientPaymentDate?: string | null;
};

export type EventoAsaas = {
  id: string;
  event: string;
  payment?: PagamentoAsaas;
  subscription?: { id: string; externalReference?: string | null };
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const PREFIXO_TAXA = 'taxa:';
const TOLERANCIA_DIAS = 3;

const STATUS_FATURA: Record<string, string> = {
  PAYMENT_CREATED: 'pending',
  PAYMENT_CONFIRMED: 'confirmed',
  PAYMENT_RECEIVED: 'received',
  PAYMENT_OVERDUE: 'overdue',
  PAYMENT_REFUNDED: 'refunded',
  PAYMENT_DELETED: 'canceled',
};

function admin() {
  if (!supabaseUrl || !serviceKey) {
    throw new Error('Supabase service role não configurado.');
  }

  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function tokenValido(recebido: string | null) {
  const esperado = process.env.ASAAS_WEBHOOK_TOKEN;

  if (!esperado || esperado.length < 32) return false;
  if (!recebido) return false;

  if (recebido.length !== esperado.length) return false;

  let diferenca = 0;
  for (let i = 0; i < esperado.length; i += 1) {
    diferenca |= esperado.charCodeAt(i) ^ recebido.charCodeAt(i);
  }

  return diferenca === 0;
}

function somarPeriodo(data: string, periodicidade: 'MONTHLY' | 'YEARLY') {
  const base = new Date(data + 'T12:00:00Z');

  if (periodicidade === 'YEARLY') base.setUTCFullYear(base.getUTCFullYear() + 1);
  else base.setUTCMonth(base.getUTCMonth() + 1);

  return base.toISOString();
}

function comoData(valor?: string | null) {
  return valor ? `${valor.slice(0, 10)}T12:00:00Z` : null;
}

type LinhaAssinatura = {
  tenant_id: string;
  plan_id: string;
  pending_plan_id: string | null;
  cycle: string;
  payment_method: string | null;
  status: string;
};

const COLUNAS = 'tenant_id, plan_id, pending_plan_id, cycle, payment_method, status';

// Guarda o motivo da falha para aparecer no painel e permitir novo processamento.
export async function registrarFalhaEvento(id: string, mensagem: string) {
  const db = admin();

  const { data } = await db.from('billing_events').select('tentativas').eq('id', id).maybeSingle();
  const tentativas = Number((data as { tentativas: number | null } | null)?.tentativas ?? 0) + 1;

  await db
    .from('billing_events')
    .update({ erro: mensagem.slice(0, 500), erro_em: new Date().toISOString(), tentativas })
    .eq('id', id);
}

export async function processarEvento(evento: EventoAsaas, opcoes: { reprocessar?: boolean } = {}) {
  const db = admin();

  if (!opcoes.reprocessar) {
    const { data: novo, error: eventoError } = await db.rpc('registrar_evento_billing', {
      p_id: evento.id,
      p_event: evento.event,
      p_payload: evento,
    });

    if (eventoError) throw new Error('Falha ao registrar evento: ' + eventoError.message);
    if (novo === false) return { duplicado: true };
  }

  // "ignorado" guarda o motivo, mas o evento conta como tratado.
  const concluir = async (ignorado?: string) => {
    await db
      .from('billing_events')
      .update({
        processado_em: new Date().toISOString(),
        erro: ignorado ?? null,
        erro_em: ignorado ? new Date().toISOString() : null,
      })
      .eq('id', evento.id);
  };

  const assinaturaAsaas = evento.subscription?.id ?? evento.payment?.subscription ?? null;
  const referenciaBruta = evento.payment?.externalReference ?? evento.subscription?.externalReference ?? null;
  const ehTaxa = Boolean(referenciaBruta?.startsWith(PREFIXO_TAXA));
  const referencia = ehTaxa ? (referenciaBruta as string).slice(PREFIXO_TAXA.length) : referenciaBruta;

  let assinatura: LinhaAssinatura | null = null;

  if (assinaturaAsaas && !ehTaxa) {
    const { data } = await db
      .from('subscriptions')
      .select(COLUNAS)
      .eq('gateway_subscription_id', assinaturaAsaas)
      .maybeSingle();

    assinatura = data as LinhaAssinatura | null;
  }

  if (!assinatura && referencia) {
    const { data } = await db.from('subscriptions').select(COLUNAS).eq('tenant_id', referencia).maybeSingle();

    assinatura = data as LinhaAssinatura | null;
  }

  if (!assinatura) {
    await concluir('Nenhuma loja encontrada para este evento');
    return { ignorado: true };
  }

  const pagamento = evento.payment;
  const statusFatura = STATUS_FATURA[evento.event];

  if (pagamento && statusFatura) {
    const pago = statusFatura === 'confirmed' || statusFatura === 'received';

    const { error } = await db.rpc('registrar_fatura', {
      p_tenant_id: assinatura.tenant_id,
      p_payment_id: pagamento.id,
      p_subscription_id: assinaturaAsaas,
      p_status: statusFatura,
      p_billing_type: pagamento.billingType ?? null,
      p_amount: pagamento.value ?? 0,
      p_due_date: pagamento.dueDate ?? null,
      p_paid_at: pago
        ? (comoData(pagamento.confirmedDate ?? pagamento.paymentDate ?? pagamento.clientPaymentDate) ??
          new Date().toISOString())
        : null,
      p_invoice_url: pagamento.invoiceUrl ?? null,
      p_kind: ehTaxa ? 'cancellation_fee' : 'subscription',
    });

    if (error) throw new Error('Falha ao registrar fatura: ' + error.message);
  }

  if (ehTaxa) {
    await concluir();
    return { fatura: 'taxa_cancelamento' };
  }

  const plano = assinatura.pending_plan_id ?? assinatura.plan_id;
  const vencimento = evento.payment?.dueDate ?? new Date().toISOString().slice(0, 10);

  // Anual no cartão cobra todo mês; anual no PIX é uma cobrança única de um ano.
  const periodicidade: 'MONTHLY' | 'YEARLY' =
    assinatura.cycle === 'YEARLY' && assinatura.payment_method !== 'CREDIT_CARD' ? 'YEARLY' : 'MONTHLY';

  let status: 'active' | 'past_due' | 'canceled' | null = null;

  if (evento.event === 'PAYMENT_CONFIRMED' || evento.event === 'PAYMENT_RECEIVED') status = 'active';
  if (evento.event === 'PAYMENT_OVERDUE') status = 'past_due';
  if (
    evento.event === 'PAYMENT_REFUNDED' ||
    evento.event === 'PAYMENT_CHARGEBACK_REQUESTED' ||
    evento.event === 'SUBSCRIPTION_DELETED'
  ) {
    status = 'canceled';
  }

  // Uma cobrança vencida de quem já cancelou não reativa nem rebaixa a assinatura.
  if (status === 'past_due' && assinatura.status === 'canceled') status = null;

  if (status) {
    const { error } = await db.rpc('aplicar_evento_assinatura', {
      p_tenant_id: assinatura.tenant_id,
      p_status: status,
      p_plan_id: status === 'active' ? plano : null,
      p_periodo_fim: status === 'active' ? somarPeriodo(vencimento, periodicidade) : null,
      p_gateway: 'asaas',
      p_gateway_subscription_id: assinaturaAsaas,
      p_cancel_at_period_end: status === 'active' ? false : null,
    });

    if (error) throw new Error('Falha ao aplicar assinatura: ' + error.message);

    if (status === 'past_due') {
      const agora = new Date();
      const limite = new Date(agora.getTime() + TOLERANCIA_DIAS * 86_400_000);

      await db
        .from('subscriptions')
        .update({ past_due_since: agora.toISOString(), grace_ends_at: limite.toISOString() })
        .eq('tenant_id', assinatura.tenant_id)
        .is('past_due_since', null);
    }

    if (status === 'canceled') {
      await db
        .from('subscriptions')
        .update({ canceled_at: new Date().toISOString() })
        .eq('tenant_id', assinatura.tenant_id)
        .is('canceled_at', null);
    }
  }

  await concluir();

  return { status };
}
