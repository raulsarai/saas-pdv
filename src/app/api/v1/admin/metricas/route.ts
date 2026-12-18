import { z } from 'zod';
import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';
import { verificarAsaas, verificarBanco } from '@/server/modules/admin-saude';

type Mes = {
  mes: string;
  cadastros: number;
  novos_pagantes: number;
  cancelados: number;
  base_inicio: number;
  gasto: number | null;
};

export const GET = withPlatformAdmin(async (_req, ctx) => {
  const [metricas, saude, banco, asaas] = await Promise.all([
    ctx.supabase.rpc('admin_metricas_saas'),
    ctx.supabase.rpc('admin_saude'),
    verificarBanco(),
    verificarAsaas(),
  ]);

  const erro = metricas.error ?? saude.error;

  if (erro) {
    console.error(JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'admin.metricas', message: erro.message }));
    throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar as métricas.');
  }

  const dados = metricas.data as {
    mrr: number;
    arpu: number | null;
    serie: Mes[];
    funil: { cadastros_maduros: number; convertidos_maduros: number };
  };

  const serie = dados.serie.map((mes) => ({
    ...mes,
    churn_pct: mes.base_inicio > 0 ? Math.round((mes.cancelados * 10000) / mes.base_inicio) / 100 : null,
    cac: mes.gasto !== null && mes.novos_pagantes > 0 ? Math.round((mes.gasto * 100) / mes.novos_pagantes) / 100 : null,
  }));

  // Médias dos 3 últimos meses fechados (o mês corrente ainda está incompleto).
  const fechados = serie.slice(0, -1).slice(-3);
  const cancelados = fechados.reduce((soma, mes) => soma + mes.cancelados, 0);
  const base = fechados.reduce((soma, mes) => soma + mes.base_inicio, 0);
  const churnMedio = base > 0 ? cancelados / base : null;

  const comGasto = fechados.filter((mes) => mes.gasto !== null);
  const gastoTotal = comGasto.reduce((soma, mes) => soma + (mes.gasto ?? 0), 0);
  const novosComGasto = comGasto.reduce((soma, mes) => soma + mes.novos_pagantes, 0);
  const cacMedio = novosComGasto > 0 ? gastoTotal / novosComGasto : null;

  const ltv = dados.arpu && churnMedio && churnMedio > 0 ? dados.arpu / churnMedio : null;
  const conversao =
    dados.funil.cadastros_maduros > 0 ? dados.funil.convertidos_maduros / dados.funil.cadastros_maduros : null;

  return Response.json(
    {
      ...dados,
      serie,
      resumo: {
        churn_medio_pct: churnMedio === null ? null : Math.round(churnMedio * 10000) / 100,
        ltv: ltv === null ? null : Math.round(ltv * 100) / 100,
        cac_medio: cacMedio === null ? null : Math.round(cacMedio * 100) / 100,
        ltv_cac: ltv !== null && cacMedio ? Math.round((ltv / cacMedio) * 10) / 10 : null,
        conversao_pct: conversao === null ? null : Math.round(conversao * 1000) / 10,
        meses_fechados: fechados.length,
      },
      saude: {
        ...(saude.data as Record<string, unknown>),
        servicos: {
          api: { estado: 'ok', ms: 0 },
          banco,
          asaas,
        },
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
});

const schema = z.object({
  mes: z.string().regex(/^\d{4}-\d{2}$/, 'Mês inválido.'),
  valor: z.number().min(0, 'Valor inválido.').max(10_000_000),
  nota: z.string().trim().max(200).nullable(),
});

export const POST = withPlatformAdmin(async (req, ctx) => {
  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const { error } = await ctx.supabase.rpc('admin_gasto_salvar', {
    p_mes: entrada.data.mes + '-01',
    p_valor: entrada.data.valor,
    p_nota: entrada.data.nota,
  });

  if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

  return Response.json({ ok: true });
});
