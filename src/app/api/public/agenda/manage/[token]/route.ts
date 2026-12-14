import { gerenciarPorToken } from '@/server/modules/public-agenda';


export async function GET(_req: Request, contexto: { params: Promise<{ token: string }> }) {
  const { token } = await contexto.params;

  try {
    const dados = await gerenciarPorToken(token);

    if (!dados) return Response.json({ message: 'Agendamento não encontrado.' }, { status: 404 });

    return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ message: 'Falha ao carregar o agendamento.' }, { status: 500 });
  }
}
