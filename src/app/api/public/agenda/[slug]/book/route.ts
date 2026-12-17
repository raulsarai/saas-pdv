import { reservaSchema, reservarPublico } from '@/server/modules/public-agenda';
import { ipDaRequisicao, limitar } from '@/server/modules/public-rate-limit';
import { recursoLiberadoPorSlug } from '@/server/modules/plan-guard';


export async function POST(req: Request, contexto: { params: Promise<{ slug: string }> }) {
  const ip = ipDaRequisicao(req);

  if (!limitar(`reserva:${ip}`, 6, 60_000)) {
    return Response.json({ message: 'Muitas tentativas. Aguarde alguns minutos.' }, { status: 429 });
  }

  const { slug } = await contexto.params;
  const corpo = await req.json().catch(() => null);
  const analisado = reservaSchema.safeParse(corpo);

  if (!analisado.success) {
    return Response.json({ message: analisado.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
  }

  if (analisado.data.website) {
    return Response.json({ message: 'Não foi possível concluir.' }, { status: 400 });
  }

  if (!(await recursoLiberadoPorSlug(slug, 'agenda.modulo'))) {
    return Response.json({ message: 'Agendamento indisponível no momento.' }, { status: 403 });
  }

  try {
    const resultado = await reservarPublico(slug, analisado.data);

    return Response.json({ ok: true, ...resultado });
  } catch (erro) {
    return Response.json({ message: erro instanceof Error ? erro.message : 'Falha ao agendar.' }, { status: 422 });
  }
}
