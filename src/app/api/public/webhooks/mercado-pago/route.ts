import { NextResponse } from 'next/server';
import { adminClient } from '@/server/supabase-admin';
import { MercadoPagoProvider, type GatewayCredentials } from '@/server/modules/payments';


export async function POST(request: Request) {
  const admin = adminClient();

  if (!admin) {
    return NextResponse.json({ error: 'Servidor sem chave de serviço.' }, { status: 500 });
  }

  const corpo = (await request.json().catch(() => null)) as {
    type?: string;
    action?: string;
    data?: { id?: string | number };
  } | null;

  const pagamentoId = corpo?.data?.id ? String(corpo.data.id) : '';

  if (!pagamentoId || (corpo?.type && corpo.type !== 'payment')) {
    return NextResponse.json({ ignored: true });
  }

  const { data: deposito } = await admin
    .from('appointment_deposits')
    .select('id, status, gateway_id, amount')
    .eq('external_id', pagamentoId)
    .maybeSingle();

  if (!deposito) {
    return NextResponse.json({ ignored: true });
  }

  if (deposito.status === 'paid') {
    return NextResponse.json({ ok: true, repetido: true });
  }

  const { data: segredo } = await admin.rpc('get_payment_gateway_secret', {
    p_gateway_id: deposito.gateway_id,
  });

  if (!segredo) {
    return NextResponse.json({ error: 'Gateway sem credenciais.' }, { status: 500 });
  }

  let credentials: GatewayCredentials = {};

  try {
    credentials = JSON.parse(segredo as string) as GatewayCredentials;
  } catch {
    return NextResponse.json({ error: 'Credenciais inválidas.' }, { status: 500 });
  }

  const provider = new MercadoPagoProvider(credentials);
  const pagamento = await provider.getPayment(pagamentoId);

  if (!pagamento) {
    return NextResponse.json({ error: 'Pagamento não encontrado.' }, { status: 404 });
  }

  if (pagamento.status !== 'approved') {
    return NextResponse.json({ ok: true, status: pagamento.status ?? 'desconhecido' });
  }

  const { error } = await admin.rpc('confirm_deposit', {
    p_deposit_id: deposito.id,
    p_external_id: pagamentoId,
    p_paid_amount: Number(pagamento.transaction_amount ?? deposito.amount),
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
