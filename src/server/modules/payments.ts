import type { SupabaseClient } from '@supabase/supabase-js';

export type GatewayProvider = 'mercado_pago' | 'stripe' | 'asaas' | 'pagseguro' | 'manual';

export type GatewayCredentials = {
  accessToken?: string;
  publicKey?: string;
  webhookSecret?: string;
};

export type PixCharge = {
  externalId: string;
  qrCode: string;
  qrCodeBase64: string;
  ticketUrl: string;
  expiresAt: string;
};

export type DepositChargeInput = {
  amount: number;
  description: string;
  payerEmail: string;
  externalReference: string;
  notificationUrl: string;
  expiresInMinutes: number;
};

export interface PaymentProvider {
  readonly id: GatewayProvider;
  createPixCharge(input: DepositChargeInput): Promise<PixCharge>;
}

export class MercadoPagoProvider implements PaymentProvider {
  readonly id = 'mercado_pago' as const;

  constructor(private readonly credentials: GatewayCredentials) {}

  private token() {
    if (!this.credentials.accessToken) {
      throw new Error('Access Token do Mercado Pago não configurado.');
    }
    return this.credentials.accessToken;
  }

  async createPixCharge(input: DepositChargeInput): Promise<PixCharge> {
    const expira = new Date(Date.now() + input.expiresInMinutes * 60_000).toISOString();

    const resposta = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token()}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': input.externalReference,
      },
      body: JSON.stringify({
        transaction_amount: Number(input.amount.toFixed(2)),
        description: input.description,
        payment_method_id: 'pix',
        external_reference: input.externalReference,
        notification_url: input.notificationUrl,
        date_of_expiration: expira,
        payer: { email: input.payerEmail },
      }),
    });

    const dados = (await resposta.json()) as {
      id?: number | string;
      point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string; ticket_url?: string } };
      message?: string;
    };

    if (!resposta.ok || !dados.point_of_interaction?.transaction_data?.qr_code) {
      throw new Error(dados.message ?? 'Mercado Pago recusou a cobrança.');
    }

    const dadosPix = dados.point_of_interaction.transaction_data;

    return {
      externalId: String(dados.id),
      qrCode: dadosPix.qr_code ?? '',
      qrCodeBase64: dadosPix.qr_code_base64 ?? '',
      ticketUrl: dadosPix.ticket_url ?? '',
      expiresAt: expira,
    };
  }

  async getPayment(paymentId: string) {
    const resposta = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${this.token()}` },
    });

    if (!resposta.ok) return null;
    return (await resposta.json()) as { status?: string; transaction_amount?: number; external_reference?: string };
  }
}

export function criarProvider(provider: GatewayProvider, credentials: GatewayCredentials): PaymentProvider {
  switch (provider) {
    case 'mercado_pago':
      return new MercadoPagoProvider(credentials);
    default:
      throw new Error(`Provedor ainda não implementado: ${provider}`);
  }
}

export type GatewayAtivo = {
  id: string;
  provider: GatewayProvider;
  depositPct: number;
  credentials: GatewayCredentials;
};

export async function carregarGatewayAtivo(admin: SupabaseClient, tenantId: string): Promise<GatewayAtivo | null> {
  const { data } = await admin
    .from('payment_gateway_settings')
    .select('id, provider, deposit_pct')
    .eq('tenant_id', tenantId)
    .eq('enabled', true)
    .order('created_at')
    .limit(1)
    .maybeSingle();

  if (!data) return null;

  const { data: segredo } = await admin.rpc('get_payment_gateway_secret', { p_gateway_id: data.id });

  if (!segredo) return null;

  let credentials: GatewayCredentials = {};

  try {
    credentials = JSON.parse(segredo as string) as GatewayCredentials;
  } catch {
    return null;
  }

  return {
    id: data.id as string,
    provider: data.provider as GatewayProvider,
    depositPct: Number(data.deposit_pct ?? 30),
    credentials,
  };
}
