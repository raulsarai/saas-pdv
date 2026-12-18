import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';
import { agregar, type LinhaLead } from '@/server/modules/leads-analytics';
import { argumentosBase, gastoDoPeriodo, lerFiltros } from '@/server/modules/leads-consulta';

export const maxDuration = 30;

export const GET = withPlatformAdmin(async (req, ctx) => {
  const filtros = lerFiltros(new URL(req.url));

  const [base, funil, opcoes, gasto] = await Promise.all([
    ctx.supabase.rpc('admin_leads_base', argumentosBase(filtros, true)),
    ctx.supabase.rpc('admin_leads_funil_eventos', {
      p_ini: new Date(filtros.iniTs).toISOString(),
      p_fim: new Date(filtros.fimTs).toISOString(),
    }),
    ctx.supabase.rpc('admin_leads_filtros'),
    gastoDoPeriodo(filtros),
  ]);

  const erro = base.error ?? funil.error ?? opcoes.error;

  if (erro) {
    console.error(JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'admin.leads.metricas', message: erro.message }));
    throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar a análise de leads.');
  }

  const linhas = (base.data ?? []) as LinhaLead[];
  const eventos = funil.data as { visitantes: number; iniciaram: number; desde: string | null };

  const dados = agregar(linhas, {
    ini: filtros.iniTs,
    fim: filtros.fimTs,
    gasto,
    eventos: { visitantes: eventos?.visitantes ?? null, iniciaram: eventos?.iniciaram ?? null, desde: eventos?.desde ?? null },
  });

  return Response.json(
    {
      filtros: { ini: filtros.ini, fim: filtros.fim, uf: filtros.uf, segmento: filtros.segmento, fonte: filtros.fonte, plano: filtros.plano, tipo: filtros.tipo },
      opcoes: opcoes.data,
      truncado: linhas.length >= 20000,
      dados,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
});
