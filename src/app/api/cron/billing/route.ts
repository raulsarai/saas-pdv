import { adminClient } from '@/server/supabase-admin';
import { encerrarDescontosVencidos } from '@/server/modules/admin-cobranca';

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

  const lembretes = await admin.rpc('billing_enfileirar_lembretes', {
    p_url: process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? new URL(req.url).origin,
  });

  const snapshot = await admin.rpc('billing_snapshot_metricas');
  await admin.rpc('leads_limpar_eventos');

  let descontos: { encerrados: number; falhas: string[] } = { encerrados: 0, falhas: [] };
  let erroDescontos: string | null = null;

  try {
    descontos = await encerrarDescontosVencidos();
  } catch (erro) {
    erroDescontos = erro instanceof Error ? erro.message : 'falha nos descontos';
  }

  return Response.json({
    ok:
      !trials.error &&
      !periodos.error &&
      !lembretes.error &&
      !snapshot.error &&
      !erroDescontos &&
      descontos.falhas.length === 0,
    descontosEncerrados: descontos.encerrados,
    trialsExpirados: trials.data ?? 0,
    periodosExpirados: periodos.data ?? 0,
    lembretesEnfileirados: lembretes.data ?? 0,
    erros: [
      trials.error?.message,
      periodos.error?.message,
      lembretes.error?.message,
      snapshot.error?.message,
      erroDescontos,
      ...descontos.falhas,
    ].filter(Boolean),
  });
}

export async function GET(req: Request) {
  return processar(req);
}

export async function POST(req: Request) {
  return processar(req);
}
