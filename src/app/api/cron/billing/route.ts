import { adminClient } from '@/server/supabase-admin';

async function processar(req: Request) {
  const segredo = process.env.CRON_SECRET;

  if (!segredo) {
    return Response.json({ message: 'CRON_SECRET não configurado.' }, { status: 503 });
  }

  if ((req.headers.get('authorization') ?? '') !== `Bearer ${segredo}`) {
    return Response.json({ message: 'Não autorizado.' }, { status: 401 });
  }

  const admin = adminClient();

  if (!admin) return Response.json({ message: 'Chave de serviço ausente.' }, { status: 503 });

  const [trials, periodos] = await Promise.all([
    admin.rpc('expirar_trials', { p_tolerancia_dias: 3 }),
    admin.rpc('expirar_periodos', { p_tolerancia_dias: 3 }),
  ]);

  return Response.json({
    ok: !trials.error && !periodos.error,
    trialsExpirados: trials.data ?? 0,
    periodosExpirados: periodos.data ?? 0,
    erros: [trials.error?.message, periodos.error?.message].filter(Boolean),
  });
}

export async function GET(req: Request) {
  return processar(req);
}

export async function POST(req: Request) {
  return processar(req);
}
