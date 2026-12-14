export type ItemVenda = {
  id: string,
  product_id: string | null,
  product_name: string,
  quantity: number,
  line_total: number,
  unit_cost: number,
  embedded_cost_amount: number,
  category_id: string | null,
};

export type ComissaoVenda = {
  sale_item_id: string | null,
  amount: number,
  status: string,
};

export type Venda = {
  id: string,
  seller_id: string | null,
  created_at: string,
  subtotal: number,
  total: number,
  discount: number,
  sale_items: ItemVenda[] | null,
  sale_commissions: ComissaoVenda[] | null,
};

export type Nomes = Record<string, string>;

export type LinhaLucro = {
  chave: string,
  nome: string,
  quantidade: number,
  vendas: number,
  receita: number,
  custo: number,
  embutidos: number,
  comissoes: number,
  lucro: number,
  margem: number,
};

type Parcial = {
  quantidade: number,
  receita: number,
  custo: number,
  embutidos: number,
  comissoes: number,
};

type Acc = {
  nome: string,
  quantidade: number,
  receita: number,
  custo: number,
  embutidos: number,
  comissoes: number,
  vendas: Set<string>,
};

type Mapa = Map<string, Acc>;

export function arredondar(valor: number) {
  return Math.round(valor * 100) / 100;
}

function diaSaoPaulo(iso: string) {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

function dataBr(iso: string) {
  const [ano, mes, dia] = iso.split('-');

  return dia + '/' + mes + '/' + ano;
}

function acumular(mapa: Mapa, chave: string, nome: string, vendaId: string, parcial: Parcial) {
  const atual = mapa.get(chave) ?? {
    nome,
    quantidade: 0,
    receita: 0,
    custo: 0,
    embutidos: 0,
    comissoes: 0,
    vendas: new Set<string>(),
  };

  atual.quantidade += parcial.quantidade;
  atual.receita += parcial.receita;
  atual.custo += parcial.custo;
  atual.embutidos += parcial.embutidos;
  atual.comissoes += parcial.comissoes;
  atual.vendas.add(vendaId);
  mapa.set(chave, atual);
}

function paraLinhas(mapa: Mapa) {
  return [...mapa.entries()]
    .filter(
      ([, acc]) =>
        acc.quantidade !== 0 ||
        Math.abs(acc.receita) > 0.004 ||
        Math.abs(acc.comissoes) > 0.004,
    )
    .map(([chave, acc]) => {
    const lucro = acc.receita - acc.custo - acc.embutidos - acc.comissoes;

    return {
      chave,
      nome: acc.nome,
      quantidade: acc.quantidade,
      vendas: acc.vendas.size,
      receita: arredondar(acc.receita),
      custo: arredondar(acc.custo),
      embutidos: arredondar(acc.embutidos),
      comissoes: arredondar(acc.comissoes),
      lucro: arredondar(lucro),
      margem: acc.receita > 0 ? arredondar((lucro / acc.receita) * 100) : 0,
    };
  });
}

export function calcularLucro(vendas: Venda[], categorias: Nomes, vendedores: Nomes) {
  const produtos: Mapa = new Map();
  const porCategoria: Mapa = new Map();
  const porVendedor: Mapa = new Map();
  const porDia: Mapa = new Map();

  let faturamento = 0;
  let descontos = 0;
  let itens = 0;
  let custo = 0;
  let embutidos = 0;
  let comissoes = 0;
  let receitaItens = 0;

  for (const venda of vendas) {
    const fator = Number(venda.subtotal) !== 0 ? Number(venda.total) / Number(venda.subtotal) : 1;
    const dia = diaSaoPaulo(venda.created_at);
    const vendedorId = venda.seller_id ?? 'sem-vendedor';
    const nomeVendedor = vendedores[vendedorId] ?? (venda.seller_id ? 'Vendedor removido' : 'Sem vendedor');

    const porItem = new Map<string, number>();
    let semItem = 0;

    for (const comissao of venda.sale_commissions ?? []) {
      if (comissao.status === 'canceled') continue;

      if (comissao.sale_item_id) {
        porItem.set(
          comissao.sale_item_id,
          (porItem.get(comissao.sale_item_id) ?? 0) + Number(comissao.amount),
        );
      } else {
        semItem += Number(comissao.amount);
      }
    }

    faturamento += Number(venda.total);
    descontos += Number(venda.discount);

    for (const item of venda.sale_items ?? []) {
      const receita = Number(item.line_total) * fator;
      const custoItem = Number(item.quantity) * Number(item.unit_cost);
      const embutidoItem = Number(item.embedded_cost_amount);
      const comissaoItem = porItem.get(item.id) ?? 0;
      const parcial = {
        quantidade: Number(item.quantity),
        receita,
        custo: custoItem,
        embutidos: embutidoItem,
        comissoes: comissaoItem,
      };

      itens += parcial.quantidade;
      receitaItens += receita;
      custo += custoItem;
      embutidos += embutidoItem;
      comissoes += comissaoItem;

      acumular(produtos, item.product_id ?? item.product_name, item.product_name, venda.id, parcial);
      acumular(
        porCategoria,
        item.category_id ?? 'sem-categoria',
        item.category_id ? (categorias[item.category_id] ?? 'Categoria removida') : 'Sem categoria',
        venda.id,
        parcial,
      );
      acumular(porVendedor, vendedorId, nomeVendedor, venda.id, parcial);
      acumular(porDia, dia, dataBr(dia), venda.id, parcial);
    }

    if (semItem !== 0) {
      const parcial = { quantidade: 0, receita: 0, custo: 0, embutidos: 0, comissoes: semItem };

      comissoes += semItem;
      acumular(porVendedor, vendedorId, nomeVendedor, venda.id, parcial);
      acumular(porDia, dia, dataBr(dia), venda.id, parcial);
    }
  }

  const lucroBruto = faturamento - custo;
  const lucroReal = faturamento - custo - embutidos - comissoes;

  return {
    resumo: {
      vendas: vendas.length,
      itens,
      faturamento: arredondar(faturamento),
      descontos: arredondar(descontos),
      ticketMedio: vendas.length > 0 ? arredondar(faturamento / vendas.length) : 0,
      custo: arredondar(custo),
      embutidos: arredondar(embutidos),
      comissoes: arredondar(comissoes),
      lucroBruto: arredondar(lucroBruto),
      lucroReal: arredondar(lucroReal),
      margemBruta: faturamento > 0 ? arredondar((lucroBruto / faturamento) * 100) : 0,
      margemReal: faturamento > 0 ? arredondar((lucroReal / faturamento) * 100) : 0,
      diferencaArredondamento: arredondar(faturamento - receitaItens),
    },
    produtos: paraLinhas(produtos).sort((a, b) => b.lucro - a.lucro),
    categorias: paraLinhas(porCategoria).sort((a, b) => b.lucro - a.lucro),
    vendedores: paraLinhas(porVendedor).sort((a, b) => b.lucro - a.lucro),
    dias: paraLinhas(porDia).sort((a, b) => a.chave.localeCompare(b.chave)),
  };
}

export type RelatorioLucro = ReturnType<typeof calcularLucro>;

export type Visao = 'produtos' | 'categorias' | 'vendedores' | 'dias';

const ROTULO_PRIMEIRA: Record<Visao, string> = {
  produtos: 'Produto',
  categorias: 'Categoria',
  vendedores: 'Vendedor',
  dias: 'Data',
};

function numeroBr(valor: number, casas: number) {
  return valor.toFixed(casas).replace('.', ',');
}

function celulaTexto(texto: string) {
  let saida = texto;

  if (/^[=+\-@\t\r]/.test(saida)) saida = "'" + saida;
  if (/[;"\n\r]/.test(saida)) saida = '"' + saida.replace(/"/g, '""') + '"';

  return saida;
}

export function montarCsv(relatorio: RelatorioLucro, visao: Visao) {
  const linhas = relatorio[visao];
  const cabecalho = [
    ROTULO_PRIMEIRA[visao],
    'Vendas',
    'Quantidade',
    'Receita',
    'Custo dos produtos',
    'Custos embutidos',
    'Comissões',
    'Lucro real',
    'Margem real (%)',
  ];

  const corpo = linhas.map((linha) => [
    celulaTexto(linha.nome),
    String(linha.vendas),
    String(linha.quantidade),
    numeroBr(linha.receita, 2),
    numeroBr(linha.custo, 2),
    numeroBr(linha.embutidos, 2),
    numeroBr(linha.comissoes, 2),
    numeroBr(linha.lucro, 2),
    numeroBr(linha.margem, 2),
  ]);

  const total = linhas.reduce(
    (soma, linha) => ({
      quantidade: soma.quantidade + linha.quantidade,
      receita: soma.receita + linha.receita,
      custo: soma.custo + linha.custo,
      embutidos: soma.embutidos + linha.embutidos,
      comissoes: soma.comissoes + linha.comissoes,
      lucro: soma.lucro + linha.lucro,
    }),
    { quantidade: 0, receita: 0, custo: 0, embutidos: 0, comissoes: 0, lucro: 0 },
  );

  corpo.push([
    'TOTAL',
    String(relatorio.resumo.vendas),
    String(total.quantidade),
    numeroBr(total.receita, 2),
    numeroBr(total.custo, 2),
    numeroBr(total.embutidos, 2),
    numeroBr(total.comissoes, 2),
    numeroBr(total.lucro, 2),
    total.receita > 0 ? numeroBr((total.lucro / total.receita) * 100, 2) : '0,00',
  ]);

  return '\uFEFF' + [cabecalho, ...corpo].map((linha) => linha.join(';')).join('\r\n') + '\r\n';
}
