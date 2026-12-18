import 'server-only';
import { AsaasError, asaasBase, type AssinaturaAsaas, type CobrancaAsaas } from '@/server/asaas';

const chave = process.env.ASAAS_API_KEY?.trim();

async function chamar<T>(caminho: string, init?: RequestInit): Promise<T> {
  if (!chave) {
    throw new AsaasError(500, 'ASAAS_API_KEY não configurada no servidor.');
  }

  const resposta = await fetch(asaasBase + caminho, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      access_token: chave,
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });

  const texto = await resposta.text();
  const corpo = texto ? JSON.parse(texto) : null;

  if (!resposta.ok) {
    const lista = (corpo as { errors?: { description?: string }[] } | null)?.errors;
    const mensagem =
      lista?.map((e) => e.description).filter(Boolean).join(' ') || 'Falha na comunicação com o Asaas.';

    throw new AsaasError(resposta.status, mensagem, corpo);
  }

  return corpo as T;
}

// Assinatura mensal (PIX ou cartão). maxPagamentos = 12 para o anual no cartão (fidelidade).
export async function criarAssinaturaMensal(input: {
  customer: string;
  valor: number;
  tipoCobranca: 'PIX' | 'CREDIT_CARD';
  descricao: string;
  referenciaExterna: string;
  vencimento: string;
  maxPagamentos?: number;
}) {
  return chamar<AssinaturaAsaas>('/subscriptions', {
    method: 'POST',
    body: JSON.stringify({
      customer: input.customer,
      billingType: input.tipoCobranca,
      value: input.valor,
      nextDueDate: input.vencimento,
      cycle: 'MONTHLY',
      description: input.descricao,
      externalReference: input.referenciaExterna,
      ...(input.maxPagamentos ? { maxPayments: input.maxPagamentos } : {}),
    }),
  });
}

// Cobrança única por PIX (anual à vista e taxa de cancelamento).
export async function criarCobrancaPix(input: {
  customer: string;
  valor: number;
  vencimento: string;
  descricao: string;
  referenciaExterna: string;
}) {
  return chamar<CobrancaAsaas>('/payments', {
    method: 'POST',
    body: JSON.stringify({
      customer: input.customer,
      billingType: 'PIX',
      value: input.valor,
      dueDate: input.vencimento,
      description: input.descricao,
      externalReference: input.referenciaExterna,
    }),
  });
}

export async function estornarCobranca(id: string, valor?: number) {
  return chamar<{ id: string; status: string }>(`/payments/${encodeURIComponent(id)}/refund`, {
    method: 'POST',
    body: JSON.stringify(valor ? { value: valor } : {}),
  });
}

// Muda o valor das próximas cobranças (e das pendentes) de uma assinatura existente.
export async function atualizarValorAssinatura(id: string, valor: number) {
  return chamar<AssinaturaAsaas>(`/subscriptions/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({ value: valor, updatePendingPayments: true }),
  });
}
