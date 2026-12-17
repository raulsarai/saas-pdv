import 'server-only';

const chave = process.env.ASAAS_API_KEY?.trim();
const ambiente = process.env.ASAAS_ENV === 'production' ? 'production' : 'sandbox';

export const asaasBase =
  ambiente === 'production' ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3';

export class AsaasError extends Error {
  status: number;
  detalhes: unknown;

  constructor(status: number, mensagem: string, detalhes?: unknown) {
    super(mensagem);
    this.status = status;
    this.detalhes = detalhes;
  }
}

export type ClienteAsaas = { id: string; name: string; cpfCnpj: string };

export type AssinaturaAsaas = {
  id: string;
  status: string;
  value: number;
  cycle: string;
  nextDueDate: string;
};

export type CobrancaAsaas = {
  id: string;
  status: string;
  invoiceUrl: string | null;
  bankSlipUrl: string | null;
  dueDate: string;
  value: number;
};

async function asaasFetch<T>(caminho: string, init?: RequestInit): Promise<T> {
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
    const mensagem = lista?.map((e) => e.description).filter(Boolean).join(' ') || 'Falha na comunicação com o Asaas.';
    throw new AsaasError(resposta.status, mensagem, corpo);
  }

  return corpo as T;
}

export async function buscarClientePorDocumento(cpfCnpj: string) {
  const dados = await asaasFetch<{ data: ClienteAsaas[] }>(
    '/customers?cpfCnpj=' + encodeURIComponent(cpfCnpj.replace(/\D/g, ''))
  );

  return dados.data[0] ?? null;
}

export async function criarCliente(input: { nome: string; cpfCnpj: string; email?: string }) {
  return asaasFetch<ClienteAsaas>('/customers', {
    method: 'POST',
    body: JSON.stringify({
      name: input.nome,
      cpfCnpj: input.cpfCnpj.replace(/\D/g, ''),
      email: input.email,
      notificationDisabled: false,
    }),
  });
}

export async function criarAssinatura(input: {
  customer: string;
  valor: number;
  ciclo: 'MONTHLY' | 'YEARLY';
  tipoCobranca: 'PIX' | 'BOLETO' | 'CREDIT_CARD';
  descricao: string;
  referenciaExterna: string;
  vencimento: string;
}) {
  return asaasFetch<AssinaturaAsaas>('/subscriptions', {
    method: 'POST',
    body: JSON.stringify({
      customer: input.customer,
      billingType: input.tipoCobranca,
      value: input.valor,
      nextDueDate: input.vencimento,
      cycle: input.ciclo,
      description: input.descricao,
      externalReference: input.referenciaExterna,
    }),
  });
}

export async function listarCobrancasDaAssinatura(id: string) {
  const dados = await asaasFetch<{ data: CobrancaAsaas[] }>('/subscriptions/' + id + '/payments');

  return dados.data;
}

export async function cancelarAssinatura(id: string) {
  return asaasFetch<{ deleted: boolean }>('/subscriptions/' + id, { method: 'DELETE' });
}
