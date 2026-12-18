// Agregações da inteligência de leads. Funções puras: recebem as linhas do banco e devolvem
// tudo que as telas e os relatórios precisam.

export type LinhaLead = {
  lead_key: string;
  origem_tipo: string;
  uf: string | null;
  cidade: string | null;
  segmento: string | null;
  tipo_negocio: string | null;
  fonte_declarada: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  last_utm_source: string | null;
  referrer_host: string | null;
  landing_page: string | null;
  dispositivo: string | null;
  sistema: string | null;
  navegador: string | null;
  criado_em: string;
  dia_semana: number;
  hora: number;
  plano: string | null;
  assinatura_status: string | null;
  status: string;
  lost_reason: string | null;
  score: number;
  vendas: number;
  produtos: number;
  clientes: number;
  tem_telefone: boolean;
  tem_email: boolean;
  tem_cnpj: boolean;
  convertido: boolean;
  ativou: boolean;
  dias_ate_pagar: number | null;
  dias_ate_ativar: number | null;
  valor_plano: number | null;
};

export type Opcoes = {
  ini: number;
  fim: number;
  gasto: number | null;
  eventos: { visitantes: number | null; iniciaram: number | null; desde: string | null };
};

export type LinhaGrupo = {
  nome: string;
  leads: number;
  cadastros: number;
  ativaram: number;
  convertidos: number;
  conversao: number | null;
  mrr: number;
  telefone_pct: number | null;
};

const DIA = 86400000;
const BRT = 3 * 3600000;

export function pct(parte: number, total: number) {
  return total > 0 ? Math.round((parte / total) * 1000) / 10 : null;
}

function arredondar(valor: number, casas = 1) {
  const fator = Math.pow(10, casas);

  return Math.round(valor * fator) / fator;
}

function media(valores: number[]) {
  return valores.length > 0 ? arredondar(valores.reduce((soma, v) => soma + v, 0) / valores.length) : null;
}

function mediana(valores: number[]) {
  if (valores.length === 0) return null;

  const ordenados = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenados.length / 2);

  return ordenados.length % 2 === 1 ? ordenados[meio] : arredondar((ordenados[meio - 1] + ordenados[meio]) / 2);
}

function dataBrt(ms: number) {
  return new Date(ms - BRT).toISOString().slice(0, 10);
}

function segundaDe(dataTexto: string) {
  const data = new Date(dataTexto + 'T12:00:00Z');
  const deslocamento = (data.getUTCDay() + 6) % 7;

  return new Date(data.getTime() - deslocamento * DIA).toISOString().slice(0, 10);
}

function texto(valor: string | null | undefined, vazio: string) {
  const limpo = (valor ?? '').trim();

  return limpo === '' ? vazio : limpo;
}

type Acumulado = {
  nome: string;
  leads: number;
  cadastros: number;
  ativaram: number;
  convertidos: number;
  mrr: number;
  telefones: number;
};

export function agrupar(linhas: LinhaLead[], campo: string, vazio: string, limite: number) {
  const mapa = new Map<string, Acumulado>();

  for (const linha of linhas) {
    const bruto = (linha as unknown as Record<string, string | null>)[campo];
    const nome = texto(bruto, vazio);
    const atual = mapa.get(nome) ?? { nome, leads: 0, cadastros: 0, ativaram: 0, convertidos: 0, mrr: 0, telefones: 0 };

    atual.leads += 1;
    if (linha.origem_tipo === 'cadastro') atual.cadastros += 1;
    if (linha.ativou) atual.ativaram += 1;
    if (linha.convertido) atual.convertidos += 1;
    if (linha.assinatura_status === 'active') atual.mrr += Number(linha.valor_plano ?? 0);
    if (linha.tem_telefone) atual.telefones += 1;

    mapa.set(nome, atual);
  }

  const resultado = Array.from(mapa.values())
    .map((item) => ({
      nome: item.nome,
      leads: item.leads,
      cadastros: item.cadastros,
      ativaram: item.ativaram,
      convertidos: item.convertidos,
      conversao: pct(item.convertidos, item.cadastros),
      mrr: arredondar(item.mrr, 2),
      telefone_pct: pct(item.telefones, item.leads),
    }))
    .sort((a, b) => b.leads - a.leads || b.convertidos - a.convertidos);

  return limite > 0 ? resultado.slice(0, limite) : resultado;
}

function faixa(valor: number, cortes: number[], rotulos: string[]) {
  for (let i = 0; i < cortes.length; i += 1) {
    if (valor <= cortes[i]) return rotulos[i];
  }

  return rotulos[rotulos.length - 1];
}

function indicadores(lista: LinhaLead[]) {
  const dias = lista.filter((l) => l.dias_ate_pagar !== null).map((l) => Number(l.dias_ate_pagar));
  const ativacao = lista.filter((l) => l.dias_ate_ativar !== null).map((l) => Number(l.dias_ate_ativar));
  const cadastros = lista.filter((l) => l.origem_tipo === 'cadastro').length;
  const convertidos = lista.filter((l) => l.convertido).length;

  return {
    leads: lista.length,
    cadastros,
    prospects: lista.length - cadastros,
    ativaram: lista.filter((l) => l.ativou).length,
    convertidos,
    quentes: lista.filter((l) => l.score >= 60 && !l.convertido && l.status !== 'lost').length,
    mrr_ganho: arredondar(
      lista.filter((l) => l.assinatura_status === 'active').reduce((soma, l) => soma + Number(l.valor_plano ?? 0), 0),
      2
    ),
    mrr_pipeline: arredondar(
      lista.filter((l) => l.status === 'trial').reduce((soma, l) => soma + Number(l.valor_plano ?? 0), 0),
      2
    ),
    tempo_medio_pagar: media(dias),
    tempo_mediano_pagar: mediana(dias),
    tempo_mediano_ativar: mediana(ativacao),
  };
}

const STATUS = ['new', 'contacted', 'qualified', 'trial', 'won', 'lost', 'disqualified'];

export function agregar(todas: LinhaLead[], opcoes: Opcoes) {
  const duracao = opcoes.fim - opcoes.ini;
  const dias = Math.max(1, Math.round(duracao / DIA));
  const iniAnterior = opcoes.ini - duracao;

  const linhas = todas.filter((l) => {
    const t = new Date(l.criado_em).getTime();

    return t >= opcoes.ini && t < opcoes.fim;
  });

  const anteriores = todas.filter((l) => {
    const t = new Date(l.criado_em).getTime();

    return t >= iniAnterior && t < opcoes.ini;
  });

  const atual = indicadores(linhas);
  const antes = indicadores(anteriores);

  const kpis = {
    ...atual,
    anterior: antes,
    lead_para_trial: pct(atual.cadastros, atual.leads),
    trial_para_pago: pct(atual.convertidos, atual.cadastros),
    trial_para_pago_anterior: pct(antes.convertidos, antes.cadastros),
    ativacao: pct(atual.ativaram, atual.cadastros),
    gasto: opcoes.gasto,
    custo_por_lead: opcoes.gasto !== null && atual.leads > 0 ? arredondar(opcoes.gasto / atual.leads, 2) : null,
    cac: opcoes.gasto !== null && atual.convertidos > 0 ? arredondar(opcoes.gasto / atual.convertidos, 2) : null,
  };

  // Funil: visitantes e quem iniciou o cadastro vêm do rastreio; o resto vem do banco.
  const temRastreio = opcoes.eventos.visitantes !== null && opcoes.eventos.visitantes > 0;

  const etapas = [
    { etapa: 'Visitantes rastreados', valor: temRastreio ? opcoes.eventos.visitantes : null },
    { etapa: 'Iniciaram o cadastro', valor: temRastreio ? opcoes.eventos.iniciaram : null },
    { etapa: 'Leads capturados', valor: atual.leads },
    { etapa: 'Criaram conta (teste)', valor: atual.cadastros },
    { etapa: 'Ativaram (1ª venda)', valor: atual.ativaram },
    { etapa: 'Assinantes', valor: atual.convertidos },
  ];

  const funil = etapas.map((item, indice) => {
    const anterior = indice > 0 ? etapas[indice - 1].valor : null;

    return {
      etapa: item.etapa,
      valor: item.valor,
      de_anterior: item.valor !== null && anterior !== null ? pct(item.valor, anterior) : null,
    };
  });

  // Série temporal (diária até 62 dias, semanal acima disso).
  const semanal = dias > 62;
  const baldes = new Map<string, { leads: number; convertidos: number }>();

  for (let ms = opcoes.ini; ms < opcoes.fim; ms += DIA) {
    const dia = dataBrt(ms);
    const chave = semanal ? segundaDe(dia) : dia;

    if (!baldes.has(chave)) baldes.set(chave, { leads: 0, convertidos: 0 });
  }

  for (const linha of linhas) {
    const dia = dataBrt(new Date(linha.criado_em).getTime());
    const chave = semanal ? segundaDe(dia) : dia;
    const balde = baldes.get(chave) ?? { leads: 0, convertidos: 0 };

    balde.leads += 1;
    if (linha.convertido) balde.convertidos += 1;

    baldes.set(chave, balde);
  }

  const serie = Array.from(baldes.entries())
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([rotulo, valores]) => ({ rotulo, leads: valores.leads, convertidos: valores.convertidos }));

  // Coortes por mês de entrada.
  const coortes = agrupar(
    linhas.map((l) => ({ ...l, mes: dataBrt(new Date(l.criado_em).getTime()).slice(0, 7) })) as unknown as LinhaLead[],
    'mes',
    'sem data',
    0
  )
    .sort((a, b) => (a.nome < b.nome ? -1 : 1))
    .map((item) => {
      const doMes = linhas.filter((l) => dataBrt(new Date(l.criado_em).getTime()).slice(0, 7) === item.nome);
      const diasPagar = doMes.filter((l) => l.dias_ate_pagar !== null).map((l) => Number(l.dias_ate_pagar));

      return {
        mes: item.nome,
        cadastros: item.cadastros,
        prospects: item.leads - item.cadastros,
        ativaram: item.ativaram,
        convertidos: item.convertidos,
        pct_ativaram: pct(item.ativaram, item.cadastros),
        pct_convertidos: pct(item.convertidos, item.cadastros),
        dias_mediano_pagar: mediana(diasPagar),
      };
    });

  // Mapa de calor: dia da semana x hora.
  const calor: number[][] = [];

  for (let d = 0; d < 7; d += 1) calor.push(new Array(24).fill(0));

  for (const linha of linhas) {
    if (linha.dia_semana >= 0 && linha.dia_semana < 7 && linha.hora >= 0 && linha.hora < 24) {
      calor[linha.dia_semana][linha.hora] += 1;
    }
  }

  // Negócio.
  const comPorte = linhas
    .filter((l) => l.origem_tipo === 'cadastro')
    .map((l) => ({
      ...l,
      porte_produtos: faixa(Number(l.produtos), [0, 9, 49], ['0', '1 a 9', '10 a 49', '50 ou mais']),
      porte_vendas: faixa(Number(l.vendas), [0, 9, 49], ['0', '1 a 9', '10 a 49', '50 ou mais']),
    })) as unknown as LinhaLead[];

  const segmentos = agrupar(linhas, 'segmento', 'não informado', 0);
  const tipos = ['comercio', 'servico', 'ambos'];
  const matriz = segmentos.slice(0, 10).map((seg) => {
    const doSegmento = linhas.filter((l) => texto(l.segmento, 'não informado') === seg.nome);

    return {
      segmento: seg.nome,
      celulas: tipos.map((tipo) => {
        const grupo = doSegmento.filter((l) => l.tipo_negocio === tipo);
        const cadastros = grupo.filter((l) => l.origem_tipo === 'cadastro').length;

        return { tipo, leads: grupo.length, conversao: pct(grupo.filter((l) => l.convertido).length, cadastros) };
      }),
    };
  });

  // Score.
  const rotulosScore = ['0 a 19', '20 a 39', '40 a 59', '60 a 79', '80 a 100'];
  const scores = rotulosScore.map((nome) => {
    const grupo = linhas.filter((l) => faixa(l.score, [19, 39, 59, 79], rotulosScore) === nome);

    return { nome, leads: grupo.length, convertidos: grupo.filter((l) => l.convertido).length };
  });

  // Perdas.
  const perdidos = linhas.filter((l) => l.status === 'lost' || l.status === 'disqualified');
  const perdas = agrupar(perdidos, 'lost_reason', 'sem motivo registrado', 0).map((i) => ({ nome: i.nome, leads: i.leads }));

  // Distribuição por status.
  const status = STATUS.map((nome) => ({ nome, leads: linhas.filter((l) => l.status === nome).length }));

  // Qualidade de dados.
  const rastreado = linhas.filter((l) => l.utm_source && l.utm_source !== 'direto').length;
  const declaradasDigitais = ['instagram', 'facebook', 'google', 'youtube', 'tiktok'];
  const semRastreio = linhas.filter(
    (l) => declaradasDigitais.includes(l.fonte_declarada ?? '') && (!l.utm_source || l.utm_source === 'direto')
  ).length;

  const qualidade = [
    { campo: 'Telefone', pct: pct(linhas.filter((l) => l.tem_telefone).length, linhas.length) },
    { campo: 'E-mail', pct: pct(linhas.filter((l) => l.tem_email).length, linhas.length) },
    { campo: 'CNPJ', pct: pct(linhas.filter((l) => l.tem_cnpj).length, linhas.length) },
    { campo: 'Cidade', pct: pct(linhas.filter((l) => l.cidade).length, linhas.length) },
    { campo: 'Segmento', pct: pct(linhas.filter((l) => l.segmento).length, linhas.length) },
    {
      campo: 'Origem declarada',
      pct: pct(linhas.filter((l) => l.fonte_declarada && l.fonte_declarada !== 'nao_informado').length, linhas.length),
    },
    { campo: 'Origem rastreada (UTM/referrer)', pct: pct(rastreado, linhas.length) },
  ];

  // Primeiro toque x último toque.
  const primeiro = agrupar(linhas.filter((l) => l.origem_tipo === 'cadastro'), 'utm_source', 'direto', 0);
  const ultimoLinhas = linhas
    .filter((l) => l.origem_tipo === 'cadastro')
    .map((l) => ({ ...l, ultimo: l.last_utm_source ?? l.utm_source })) as unknown as LinhaLead[];
  const ultimo = agrupar(ultimoLinhas, 'ultimo', 'direto', 0);
  const nomesToque = Array.from(new Set([...primeiro.map((i) => i.nome), ...ultimo.map((i) => i.nome)]));
  const primeiroXUltimo = nomesToque
    .map((nome) => ({
      nome,
      primeiro: primeiro.find((i) => i.nome === nome)?.leads ?? 0,
      ultimo: ultimo.find((i) => i.nome === nome)?.leads ?? 0,
    }))
    .sort((a, b) => b.primeiro + b.ultimo - (a.primeiro + a.ultimo))
    .slice(0, 10);

  // Campanhas.
  const campanhas = agrupar(
    linhas
      .filter((l) => l.utm_campaign)
      .map((l) => ({
        ...l,
        campanha_chave: texto(l.utm_source, 'direto') + ' / ' + texto(l.utm_medium, '-') + ' / ' + texto(l.utm_campaign, '-'),
      })) as unknown as LinhaLead[],
    'campanha_chave',
    '-',
    20
  );

  return {
    periodo: { dias, semanal },
    kpis,
    funil,
    rastreio: { ativo: temRastreio, desde: opcoes.eventos.desde },
    serie,
    status,
    origem: {
      declarada: agrupar(linhas, 'fonte_declarada', 'não informado', 0),
      fonte: agrupar(linhas, 'utm_source', 'direto', 0),
      meio: agrupar(linhas, 'utm_medium', 'sem meio', 0),
      primeiro_x_ultimo: primeiroXUltimo,
      campanhas,
      referrers: agrupar(linhas.filter((l) => l.referrer_host), 'referrer_host', '-', 10).map((i) => ({ nome: i.nome, leads: i.leads })),
      paginas: agrupar(linhas.filter((l) => l.landing_page), 'landing_page', '-', 10).map((i) => ({ nome: i.nome, leads: i.leads })),
      sem_rastreio: semRastreio,
    },
    geografia: {
      uf: agrupar(linhas, 'uf', 'não informado', 0),
      cidades: agrupar(linhas, 'cidade', 'não informado', 15),
    },
    negocio: {
      segmento: segmentos,
      tipo: agrupar(linhas, 'tipo_negocio', 'não informado', 0),
      plano: agrupar(linhas, 'plano', 'sem plano', 0),
      porte_produtos: agrupar(comPorte, 'porte_produtos', '-', 0),
      porte_vendas: agrupar(comPorte, 'porte_vendas', '-', 0),
      matriz,
    },
    tecnologia: {
      dispositivo: agrupar(linhas, 'dispositivo', 'não identificado', 0),
      sistema: agrupar(linhas, 'sistema', 'não identificado', 0),
      navegador: agrupar(linhas, 'navegador', 'não identificado', 0),
    },
    momento: { calor },
    coortes,
    scores,
    perdas,
    qualidade,
  };
}

export type Resultado = ReturnType<typeof agregar>;
