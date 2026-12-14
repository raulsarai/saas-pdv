import { z } from 'zod';
import { horariosPublicos } from '@/server/modules/public-agenda';
import { ipDaRequisicao, limitar } from '@/server/modules/public-rate-limit';


export async function GET(req: Request, contexto: { params: Promise<{ slug: string }> }) {
  const ip = ipDaRequisicao(req);

  if (!limitar(`disp:${ip}`, 60, 60_000)) {
    return Response.json({ message: 'Muitas consultas. Aguarde um instante.' }, { status: 429 });
  }

  const { slug } = await contexto.params;
  const url = new URL(req.url);
  const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(url.searchParams.get('date'));
  const professionalId = z.string().uuid().safeParse(url.searchParams.get('professionalId'));
  const serviceIds = (url.searchParams.get('serviceIds') ?? '').split(',').filter(Boolean);

  if (!date.success || !professionalId.success || serviceIds.length === 0) {
    return Response.json({ message: 'Informe data, profissional e serviços.' }, { status: 400 });
  }

  try {
    const dados = await horariosPublicos(slug, { date: date.data, professionalId: professionalId.data, serviceIds });

    return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
  } catch (erro) {
    return Response.json({ message: erro instanceof Error ? erro.message : 'Falha ao consultar horários.' }, { status: 500 });
  }
}
