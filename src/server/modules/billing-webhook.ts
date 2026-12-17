import { createClient } from '@supabase/supabase-js';

type EventoAsaas = {
  id: string;
  event: string;
  payment?: {
    id: string;
    subscription?: string | null;
    externalReference?: string | null;
    dueDate?: string;
    status?: string;
  };
  subscription?: { id: string; externalReference?: string | null };
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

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

function somarCiclo(data: string, ciclo: string) {
  const base = new Date(data + 'T12:00:00Z');

  if (ciclo === 'YEARLY') base.setUTCFullYear(base.getUTCFullYear() + 1);
  else base.setUTCMonth(base.getUTCMonth() + 1);

  return base.toISOString();
}

export async function processarEvento(evento: EventoAsaas) {
  const db = admin();

  const { data: novo, error: eventoError } = await db.rpc('registrar_evento_billing', {
    p_id: evento.id,
    p_event: evento.event,
    p_payload: evento,
  });

  if (eventoError) throw new Error('Falha ao registrar evento: ' + eventoError.message);
  if (novo === false) return { duplicado: true };

  const assinaturaAsaas = evento.subscription?.id ?? evento.payment?.subscription ?? null;
  const referencia = evento.payment?.externalReference ?? evento.subscription?.externalReference ?? null;

  let assinatura: { tenant_id: string; plan_id: string; pending_plan_id: string | null; cycle: string } | null = null;

  if (assinaturaAsaas) {
    const { data } = await db
      .from('subscriptions')
      .select('tenant_id, plan_id, pending_plan_id, cycle')
      .eq('gateway_subscription_id', assinaturaAsaas)
      .maybeSingle();

    assinatura = data;
  }

  if (!assinatura && referencia) {
    const { data } = await db
      .from('subscriptions')
      .select('tenant_id, plan_id, pending_plan_id, cycle')
      .eq('tenant_id', referencia)
      .maybeSingle();

    assinatura = data;
  }

  if (!assinatura) {
    await db.from('billing_events').update({ processado_em: new Date().toISOString() }).eq('id', evento.id);
    return { ignorado: true };
  }

  const plano = assinatura.pending_plan_id ?? assinatura.plan_id;
  const vencimento = evento.payment?.dueDate ?? new Date().toISOString().slice(0, 10);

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

  if (status) {
    const { error } = await db.rpc('aplicar_evento_assinatura', {
      p_tenant_id: assinatura.tenant_id,
      p_status: status,
      p_plan_id: status === 'active' ? plano : null,
      p_periodo_fim: status === 'active' ? somarCiclo(vencimento, assinatura.cycle) : null,
      p_gateway: 'asaas',
      p_gateway_subscription_id: assinaturaAsaas,
    });

    if (error) throw new Error('Falha ao aplicar assinatura: ' + error.message);
  }

  await db.from('billing_events').update({ processado_em: new Date().toISOString() }).eq('id', evento.id);

  return { status };
}
