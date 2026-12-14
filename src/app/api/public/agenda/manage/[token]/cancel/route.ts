import { cancelarPublico, gerenciarPorToken } from '@/server/modules/public-agenda';
import { ipDaRequisicao, limitar } from '@/server/modules/public-rate-limit';


export async function POST(req: Request, contexto: { params: Promise<{ token: string }> }) {
  if (!limitar(`cancelar:${ipDaRequisicao(req)}`, 6, 60_000)) {
    return Response.json({ message: 'Muitas tentativas. Aguarde.' }, { status: 429 });
  }

  const { token } = await contexto.params;
  const existente = await gerenciarPorToken(token).catch(() => null);

  if (!existente) return Response.json({ message: 'Agendamento não encontrado.' }, { status: 404 });

  try {
    await cancelarPublico(token);

    return Response.json({ ok: true });
  } catch (erro) {
    return Response.json({ message: erro instanceof Error ? erro.message : 'Falha ao cancelar.' }, { status: 422 });
  }
}
