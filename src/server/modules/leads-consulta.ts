import { adminClient } from '@/server/supabase-admin';

const BRT = 3 * 3600000;
const DIA = 86400000;

export type FiltrosLeads = {
  ini: string;
  fim: string;
  iniTs: number;
  fimTs: number;
  uf: string | null;
  segmento: string | null;
  fonte: string | null;
  plano: string | null;
  tipo: string | null;
};

function dataValida(valor: string | null) {
  return valor && /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(new Date(valor + 'T12:00:00Z').getTime()) ? valor : null;
}

function somarDias(data: string, dias: number) {
  return new Date(new Date(data + 'T12:00:00Z').getTime() + dias * DIA).toISOString().slice(0, 10);
}

function texto(valor: string | null, max: number) {
  const limpo = (valor ?? '').trim().slice(0, max);

  return limpo === '' ? null : limpo;
}

export function lerFiltros(url: URL): FiltrosLeads {
  const hoje = new Date(Date.now() - BRT).toISOString().slice(0, 10);

  let fim = dataValida(url.searchParams.get('fim')) ?? hoje;
  let ini = dataValida(url.searchParams.get('ini')) ?? somarDias(fim, -89);

  if (ini > fim) [ini, fim] = [fim, ini];
  if (new Date(fim).getTime() - new Date(ini).getTime() > 800 * DIA) ini = somarDias(fim, -800);

  const uf = texto(url.searchParams.get('uf'), 2)?.toUpperCase() ?? null;
  const plano = texto(url.searchParams.get('plano'), 20);
  const tipo = texto(url.searchParams.get('tipo'), 20);

  return {
    ini,
    fim,
    iniTs: new Date(ini + 'T00:00:00-03:00').getTime(),
    fimTs: new Date(somarDias(fim, 1) + 'T00:00:00-03:00').getTime(),
    uf: uf && /^[A-Z]{2}$/.test(uf) ? uf : null,
    segmento: texto(url.searchParams.get('segmento'), 40),
    fonte: texto(url.searchParams.get('fonte'), 40),
    plano: plano && ['essencial', 'pro', 'scale'].includes(plano) ? plano : null,
    tipo: tipo && ['cadastro', 'prospect'].includes(tipo) ? tipo : null,
  };
}

export function argumentosBase(filtros: FiltrosLeads, comAnterior: boolean) {
  const duracao = filtros.fimTs - filtros.iniTs;

  return {
    p_ini: new Date(comAnterior ? filtros.iniTs - duracao : filtros.iniTs).toISOString(),
    p_fim: new Date(filtros.fimTs).toISOString(),
    p_uf: filtros.uf,
    p_segmento: filtros.segmento,
    p_fonte: filtros.fonte,
    p_plano: filtros.plano,
    p_tipo: filtros.tipo,
  };
}

// Gasto de marketing lançado em /admin/metricas, distribuído pelos dias do período.
export async function gastoDoPeriodo(filtros: FiltrosLeads): Promise<number | null> {
  const admin = adminClient();

  if (!admin) return null;

  const { data, error } = await admin.from('marketing_spend').select('mes, valor');

  if (error || !data || data.length === 0) return null;

  let total = 0;
  let encontrou = false;

  for (const linha of data as { mes: string; valor: number | string }[]) {
    const [ano, numero] = linha.mes.slice(0, 7).split('-').map(Number);
    const diasMes = new Date(Date.UTC(ano, numero, 0)).getUTCDate();
    const inicioMes = new Date(linha.mes.slice(0, 10) + 'T00:00:00-03:00').getTime();
    const duracaoMes = diasMes * DIA;
    const sobreposicao = Math.min(filtros.fimTs, inicioMes + duracaoMes) - Math.max(filtros.iniTs, inicioMes);

    if (sobreposicao > 0) {
      total += (Number(linha.valor) * sobreposicao) / duracaoMes;
      encontrou = true;
    }
  }

  return encontrou ? Math.round(total * 100) / 100 : null;
}
