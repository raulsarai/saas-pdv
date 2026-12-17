import { NextRequest } from 'next/server';
import { processarEvento, tokenValido } from '@/server/modules/billing-webhook';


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
    console.error(
      JSON.stringify({
        level: 'ERROR',
        where: 'webhook.asaas',
        event: evento.event,
        message: erro instanceof Error ? erro.message : 'erro desconhecido',
      })
    );

    return Response.json({ message: 'Falha ao processar.' }, { status: 500 });
  }
}
