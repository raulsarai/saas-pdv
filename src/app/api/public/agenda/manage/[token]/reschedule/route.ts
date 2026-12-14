import { remarcarSchema, remarcarPublico } from '@/server/modules/public-agenda';
import { ipDaRequisicao, limitar } from '@/server/modules/public-rate-limit';


export async function POST(req: Request, contexto: { params: Promise<{ token: string }> }) {
  if (!limitar(`remarcar:${ipDaRequisicao(req)}`, 6, 60_000)) {
    return Response.json({ message: 'Muitas tentativas. Aguarde.' }, { status: 429 });
  }

  const { token } = await contexto.params;
  const corpo = await req.json().catch(() => null);
  const analisado = remarcarSchema.safeParse(corpo);

  if (!analisado.success) {
    return Response.json({ message: 'Informe a nova data e o horário.' }, { status: 400 });
  }

  try {
    const resultado = await remarcarPublico(token, analisado.data);

    return Response.json({ ok: true, ...resultado });
  } catch (erro) {
    return Response.json({ message: erro instanceof Error ? erro.message : 'Falha ao remarcar.' }, { status: 422 });
  }
}
