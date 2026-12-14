import { NextResponse } from 'next/server';
import { adminClient } from '@/server/supabase-admin';
import { carregarGatewayAtivo, criarProvider } from '@/server/modules/payments';


export async function POST(request: Request) {
  const admin = adminClient();

  if (!admin) {
    return NextResponse.json({ error: 'Servidor sem chave de serviço.' }, { status: 500 });
  }

  const corpo = (await request.json().catch(() => null)) as { token?: string } | null;
  const token = corpo?.token?.trim();

  if (!token) {
    return NextResponse.json({ error: 'Token do agendamento ausente.' }, { status: 400 });
  }

  const { data: agendamento } = await admin
    .from('appointments')
    .select('id, tenant_id, status, customer_name, customer_email, deposit_status')
    .eq('public_token', token)
    .maybeSingle();

  if (!agendamento) {
    return NextResponse.json({ error: 'Agendamento não encontrado.' }, { status: 404 });
  }

  if (['canceled', 'completed', 'no_show'].includes(agendamento.status)) {
    return NextResponse.json({ error: 'Este agendamento não aceita sinal.' }, { status: 409 });
  }

  if (agendamento.deposit_status === 'paid') {
    return NextResponse.json({ error: 'Sinal já pago.' }, { status: 409 });
  }

  const gateway = await carregarGatewayAtivo(admin, agendamento.tenant_id);

  if (!gateway) {
    return NextResponse.json({ error: 'Loja sem gateway de sinal ativo.' }, { status: 409 });
  }

  const { data: itens } = await admin
    .from('appointment_items')
    .select('price')
    .eq('appointment_id', agendamento.id);

  const subtotal = (itens ?? []).reduce((soma, item) => soma + Number(item.price ?? 0), 0);
  const valor = Math.round(subtotal * gateway.depositPct) / 100;

  if (valor <= 0) {
    return NextResponse.json({ error: 'Valor de sinal inválido.' }, { status: 409 });
  }

  const { data: deposito, error: erroDeposito } = await admin
    .from('appointment_deposits')
    .insert({
      tenant_id: agendamento.tenant_id,
      appointment_id: agendamento.id,
      gateway_id: gateway.id,
      provider: gateway.provider,
      amount: valor,
    })
    .select('id')
    .single();

  if (erroDeposito || !deposito) {
    return NextResponse.json({ error: 'Não foi possível registrar a cobrança.' }, { status: 500 });
  }

  try {
    const provider = criarProvider(gateway.provider, gateway.credentials);
    const origem = new URL(request.url).origin;

    const cobranca = await provider.createPixCharge({
      amount: valor,
      description: `Sinal do agendamento - ${agendamento.customer_name}`,
      payerEmail: agendamento.customer_email || 'cliente@example.com',
      externalReference: deposito.id,
      notificationUrl: `${origem}/api/public/webhooks/mercado-pago`,
      expiresInMinutes: 30,
    });

    await admin
      .from('appointment_deposits')
      .update({
        external_id: cobranca.externalId,
        qr_code: cobranca.qrCode,
        qr_code_base64: cobranca.qrCodeBase64,
        ticket_url: cobranca.ticketUrl,
        expires_at: cobranca.expiresAt,
      })
      .eq('id', deposito.id);

    await admin
      .from('appointments')
      .update({ deposit_required: true, deposit_status: 'pending', deposit_amount: valor })
      .eq('id', agendamento.id);

    return NextResponse.json({
      deposit_id: deposito.id,
      amount: valor,
      qr_code: cobranca.qrCode,
      qr_code_base64: cobranca.qrCodeBase64,
      ticket_url: cobranca.ticketUrl,
      expires_at: cobranca.expiresAt,
    });
  } catch (erro) {
    await admin.from('appointment_deposits').update({ status: 'failed' }).eq('id', deposito.id);

    return NextResponse.json(
      { error: erro instanceof Error ? erro.message : 'Falha ao gerar a cobrança.' },
      { status: 502 },
    );
  }
}
