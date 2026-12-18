import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';
import { adminClient } from '@/server/supabase-admin';
import { paraCsv } from '@/server/zip';
import { agregar, type LinhaLead } from '@/server/modules/leads-analytics';
import { argumentosBase, gastoDoPeriodo, lerFiltros } from '@/server/modules/leads-consulta';

export const maxDuration = 60;

type Linha = Record<string, unknown>;

const TIPOS = ['lista', 'origem', 'campanhas', 'demografia', 'negocio', 'perdas', 'qualidade', 'coortes'];

function grupo(nomeColuna: string, itens: Linha[]) {
  return itens.map((item) => ({
    [nomeColuna]: item.nome,
    leads: item.leads,
    cadastros: item.cadastros,
    ativaram: item.ativaram,
    assinantes: item.convertidos,
    conversao_pct: item.conversao,
    mrr_estimado: item.mrr,
    com_telefone_pct: item.telefone_pct,
  }));
}

export const GET = withPlatformAdmin(async (req, ctx) => {
  const url = new URL(req.url);
  const tipo = url.searchParams.get('relatorio') ?? 'lista';

  if (!TIPOS.includes(tipo)) throw new ApiError(422, 'VALIDATION_ERROR', 'Relatório inválido.');

  const filtros = lerFiltros(url);
  let linhas: Linha[] = [];

  if (tipo === 'lista') {
    const { data, error } = await ctx.supabase.rpc('admin_leads_lista', {
      p_ini: new Date(filtros.iniTs).toISOString(),
      p_fim: new Date(filtros.fimTs).toISOString(),
      p_uf: filtros.uf,
      p_segmento: filtros.segmento,
      p_fonte: filtros.fonte,
      p_plano: filtros.plano,
      p_tipo: filtros.tipo,
      p_status: url.searchParams.get('status') || null,
      p_score_min: Number(url.searchParams.get('scoreMin')) || null,
      p_busca: url.searchParams.get('busca') || null,
      p_so_telefone: url.searchParams.get('soTelefone') === '1',
      p_so_cnpj: url.searchParams.get('soCnpj') === '1',
      p_ordem: 'recentes',
      p_limite: 5000,
      p_deslocamento: 0,
    });

    if (error) throw new ApiError(500, 'EXPORT_FAILED', 'Não foi possível gerar o relatório.');

    linhas = ((data ?? []) as Linha[]).map((l) => {
      const { total, tenant_id, ...resto } = l;

      void total;
      void tenant_id;

      return resto;
    });
  } else {
    const [base, gasto] = await Promise.all([
      ctx.supabase.rpc('admin_leads_base', argumentosBase(filtros, true)),
      gastoDoPeriodo(filtros),
    ]);

    if (base.error) throw new ApiError(500, 'EXPORT_FAILED', 'Não foi possível gerar o relatório.');

    const r = agregar((base.data ?? []) as LinhaLead[], {
      ini: filtros.iniTs,
      fim: filtros.fimTs,
      gasto,
      eventos: { visitantes: null, iniciaram: null, desde: null },
    });

    if (tipo === 'origem') {
      linhas = [
        ...grupo('origem', r.origem.fonte.map((i) => ({ ...i, nome: 'fonte: ' + i.nome }))),
        ...grupo('origem', r.origem.meio.map((i) => ({ ...i, nome: 'meio: ' + i.nome }))),
        ...grupo('origem', r.origem.declarada.map((i) => ({ ...i, nome: 'declarada: ' + i.nome }))),
      ];
    } else if (tipo === 'campanhas') {
      linhas = grupo('campanha', r.origem.campanhas);
    } else if (tipo === 'demografia') {
      linhas = [
        ...grupo('local', r.geografia.uf.map((i) => ({ ...i, nome: 'UF: ' + i.nome }))),
        ...grupo('local', r.geografia.cidades.map((i) => ({ ...i, nome: 'cidade: ' + i.nome }))),
      ];
    } else if (tipo === 'negocio') {
      linhas = [
        ...grupo('perfil', r.negocio.segmento.map((i) => ({ ...i, nome: 'segmento: ' + i.nome }))),
        ...grupo('perfil', r.negocio.tipo.map((i) => ({ ...i, nome: 'tipo: ' + i.nome }))),
        ...grupo('perfil', r.negocio.plano.map((i) => ({ ...i, nome: 'plano: ' + i.nome }))),
      ];
    } else if (tipo === 'perdas') {
      linhas = r.perdas.map((i) => ({ motivo: i.nome, leads: i.leads }));
    } else if (tipo === 'qualidade') {
      linhas = r.qualidade.map((i) => ({ campo: i.campo, preenchido_pct: i.pct }));
    } else {
      linhas = r.coortes.map((i) => ({ ...i }));
    }
  }

  await adminClient()
    ?.from('admin_audit')
    .insert({
      admin_user_id: ctx.userId,
      tenant_id: null,
      action: 'exportar_leads',
      details: { tipo, periodo: [filtros.ini, filtros.fim], linhas: linhas.length },
    });

  return new Response(paraCsv(linhas), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="leads-${tipo}-${filtros.ini}-a-${filtros.fim}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
});
