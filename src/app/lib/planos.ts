export type Plano = "essencial" | "pro" | "scale";

export const ORDEM: Plano[] = ["essencial", "pro", "scale"];

export const NOME_PLANO: Record<Plano, string> = {
  essencial: "Essencial",
  pro: "Pro",
  scale: "Scale",
};

export type Recurso =
  | "dash.indicadores"
  | "dash.periodo"
  | "dash.categoria"
  | "dash.custos"
  | "dash.estoque"
  | "dash.meta"
  | "dash.atributo"
  | "dash.fornecedor"
  | "dash.ranking"
  | "dash.estoque_baixo"
  | "dash.promocoes"
  | "rel.vendas"
  | "rel.lucro"
  | "rel.cmv"
  | "rel.curva_abc"
  | "rel.estoque"
  | "rel.clientes"
  | "rel.cancelamentos"
  | "rel.caixa"
  | "rel.uso_interno"
  | "rel.perdas"
  | "rel.promocoes"
  | "rel.reposicao"
  | "rel.fidelidade"
  | "rel.comissoes";

export const RECURSOS: Record<Recurso, { plano: Plano; nome: string }> = {
  "dash.indicadores": { plano: "essencial", nome: "Indicadores do período" },
  "dash.periodo": { plano: "essencial", nome: "Filtro de período" },
  "dash.categoria": { plano: "essencial", nome: "Faturamento por categoria" },
  "dash.custos": { plano: "pro", nome: "Custos, lucro bruto e margem bruta" },
  "dash.estoque": { plano: "pro", nome: "Valor e unidades em estoque" },
  "dash.meta": { plano: "pro", nome: "Meta de faturamento mensal" },
  "dash.atributo": { plano: "pro", nome: "Faturamento por atributo" },
  "dash.fornecedor": { plano: "pro", nome: "Faturamento e compras por fornecedor" },
  "dash.ranking": { plano: "pro", nome: "Ranking de variações mais vendidas" },
  "dash.estoque_baixo": { plano: "pro", nome: "Alerta de estoque baixo" },
  "dash.promocoes": { plano: "pro", nome: "Painel de promoções ativas" },
  "rel.vendas": { plano: "essencial", nome: "Relatório de vendas" },
  "rel.lucro": { plano: "essencial", nome: "Relatório de lucro" },
  "rel.cmv": { plano: "pro", nome: "Relatório de CMV" },
  "rel.curva_abc": { plano: "scale", nome: "Curva ABC" },
  "rel.estoque": { plano: "pro", nome: "Relatório de estoque" },
  "rel.clientes": { plano: "essencial", nome: "Relatório de clientes" },
  "rel.cancelamentos": { plano: "essencial", nome: "Relatório de cancelamentos" },
  "rel.caixa": { plano: "essencial", nome: "Relatório de caixa" },
  "rel.uso_interno": { plano: "pro", nome: "Relatório de uso interno / cortesia" },
  "rel.perdas": { plano: "pro", nome: "Relatório de perdas" },
  "rel.promocoes": { plano: "pro", nome: "Relatório de promoções" },
  "rel.reposicao": { plano: "pro", nome: "Relatório de reposição" },
  "rel.fidelidade": { plano: "pro", nome: "Fidelidade e cashback" },
  "rel.comissoes": { plano: "scale", nome: "Comissões" },
};

export function nivel(plano: Plano) {
  return ORDEM.indexOf(plano);
}

export function libera(acesso: Plano, recurso: Recurso) {
  return nivel(acesso) >= nivel(RECURSOS[recurso].plano);
}

export function planoDoRecurso(recurso: Recurso) {
  return RECURSOS[recurso].plano;
}

export function rotuloBloqueio(recurso: Recurso) {
  return `Disponível no plano ${NOME_PLANO[planoDoRecurso(recurso)]}`;
}
