import { NextRequest } from 'next/server';
import { processarEvento, registrarFalhaEvento, tokenValido } from '@/server/modules/billing-webhook';

export async function POST(req: NextRequest) {
  if (!tokenValido(req.headers.get('asaas-access-token'))) {
    return Response.json({ message: 'Token inválido.' }, { status: 401 });
  }

  const evento = await req.json().catch(() => null);

  if (!evento?.id || !evento?.event) {
    return Response.json({ message: 'Evento inválido.' }, { status: 400 });
  }

  try {
    const resultado = await processarEvento(evento);

    return Response.json({ received: true, ...resultado }, { status: 200 });
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : 'erro desconhecido';

    console.error(
      JSON.stringify({
        level: 'ERROR',
        where: 'webhook.asaas',
        event: evento.event,
        message: mensagem,
      })
    );

    await registrarFalhaEvento(String(evento.id), mensagem).catch(() => undefined);

    return Response.json({ message: 'Falha ao processar.' }, { status: 500 });
  }
}
