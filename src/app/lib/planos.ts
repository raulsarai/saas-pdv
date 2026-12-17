export type Plano = "essencial" | "pro" | "scale";

export const ORDEM: Plano[] = ["essencial", "pro", "scale"];

export const NOME_PLANO: Record<Plano, string> = {
  essencial: "Essencial",
  pro: "Pro",
  scale: "Scale",
};

export const LIMITES = {
  fotosPorProduto: { essencial: 3, pro: 5, scale: 8 },
  produtos: { essencial: 100, pro: 1000, scale: null },
  clientes: { essencial: 300, pro: 3000, scale: null },
} as const;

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
  | "rel.comissoes"
  | "pdv.varejo"
  | "pdv.atacado"
  | "pdv.busca"
  | "pdv.kits"
  | "pdv.preco_manual"
  | "pdv.multi_pagamento"
  | "pdv.formas_pagamento"
  | "pdv.desconto"
  | "pdv.cliente_rapido"
  | "pdv.exigir_nome"
  | "pdv.desc_funcionario"
  | "pdv.cortesia"
  | "pdv.cashback"
  | "pdv.promocoes"
  | "pdv.comissao"
  | "pdv.cupom_tela"
  | "pdv.impressao_termica"
  | "pdv.copiar_cupom"
  | "pdv.cancelar"
  | "pdv.reabrir"
  | "pdv.pedidos_catalogo"
  | "pdv.modo_caixa"
  | "cli.completo"
  | "cli.marketing"
  | "cli.nascimento"
  | "cli.historico"
  | "cli.aniversariantes"
  | "cli.inativos"
  | "cli.fidelidade"
  | "prod.recorte"
  | "prod.kits"
  | "prod.insumos"
  | "prod.fornecedores"
  | "prod.importacao"
  | "prod.atualizacao_massa"
  | "prod.atacado"
  | "catalogo.vitrine"
  | "catalogo.whatsapp"
  | "catalogo.pedidos"
  | "catalogo.reserva"
  | "equipe.auditoria"
  | "equipe.papeis"
  | "equipe.login"
  | "integ.google_agenda"
  | "integ.pagamentos"
  | "integ.whatsapp"
  | "caixa.por_forma"
  | "agenda.modulo"
  | "comissoes.modulo"
  | "estoque.reposicao"
  | "estoque.promocoes"
  | "estoque.compras"
  | "estoque.fornecedores"
  | "estoque.insumos"
  | "estoque.perdas";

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
  "rel.uso_interno": { plano: "scale", nome: "Relatório de uso interno / cortesia" },
  "rel.perdas": { plano: "scale", nome: "Relatório de perdas" },
  "rel.promocoes": { plano: "pro", nome: "Relatório de promoções" },
  "rel.reposicao": { plano: "pro", nome: "Relatório de reposição" },
  "rel.fidelidade": { plano: "pro", nome: "Fidelidade e cashback" },
  "rel.comissoes": { plano: "scale", nome: "Comissões" },
  "pdv.varejo": { plano: "essencial", nome: "Venda no varejo" },
  "pdv.atacado": { plano: "pro", nome: "Venda no atacado" },
  "pdv.busca": { plano: "essencial", nome: "Busca por nome e SKU" },
  "pdv.kits": { plano: "pro", nome: "Venda de kits" },
  "pdv.preco_manual": { plano: "essencial", nome: "Preço manual por item" },
  "pdv.multi_pagamento": { plano: "pro", nome: "Vários pagamentos na mesma venda" },
  "pdv.formas_pagamento": { plano: "essencial", nome: "Formas de pagamento configuráveis" },
  "pdv.desconto": { plano: "essencial", nome: "Desconto na venda" },
  "pdv.cliente_rapido": { plano: "essencial", nome: "Cadastro rápido de cliente" },
  "pdv.exigir_nome": { plano: "pro", nome: "Exigir nome do cliente" },
  "pdv.desc_funcionario": { plano: "pro", nome: "Desconto de funcionário" },
  "pdv.cortesia": { plano: "scale", nome: "Uso interno / cortesia" },
  "pdv.cashback": { plano: "pro", nome: "Cashback no PDV" },
  "pdv.promocoes": { plano: "pro", nome: "Promoções automáticas no PDV" },
  "pdv.comissao": { plano: "scale", nome: "Comissão do vendedor" },
  "pdv.cupom_tela": { plano: "essencial", nome: "Cupom na tela" },
  "pdv.impressao_termica": { plano: "pro", nome: "Impressão térmica do cupom" },
  "pdv.copiar_cupom": { plano: "essencial", nome: "Copiar cupom para WhatsApp" },
  "pdv.cancelar": { plano: "essencial", nome: "Cancelar venda" },
  "pdv.reabrir": { plano: "pro", nome: "Reabrir venda" },
  "pdv.pedidos_catalogo": { plano: "pro", nome: "Importar pedido do catálogo" },
  "pdv.modo_caixa": { plano: "essencial", nome: "Modo caixa" },
  "cli.completo": { plano: "essencial", nome: "Cadastro completo de cliente" },
  "cli.marketing": { plano: "pro", nome: "Consentimento de promoções e novidades" },
  "cli.nascimento": { plano: "pro", nome: "Aniversário do cliente" },
  "cli.historico": { plano: "pro", nome: "Histórico de compras do cliente" },
  "cli.aniversariantes": { plano: "pro", nome: "Aniversariantes" },
  "cli.inativos": { plano: "pro", nome: "Clientes inativos" },
  "cli.fidelidade": { plano: "pro", nome: "Fidelidade e cashback" },
  "prod.recorte": { plano: "pro", nome: "Editor de recorte de imagem" },
  "prod.kits": { plano: "pro", nome: "Kits (produto composto)" },
  "prod.insumos": { plano: "pro", nome: "Ficha técnica com insumos" },
  "prod.fornecedores": { plano: "pro", nome: "Fornecedores por produto" },
  "prod.importacao": { plano: "pro", nome: "Importação de produtos por planilha" },
  "prod.atualizacao_massa": { plano: "pro", nome: "Atualização em massa por planilha" },
  "prod.atacado": { plano: "pro", nome: "Preço de atacado no cadastro" },
  "catalogo.vitrine": { plano: "essencial", nome: "Catálogo público (vitrine)" },
  "catalogo.whatsapp": { plano: "pro", nome: "Botão de WhatsApp no catálogo" },
  "catalogo.pedidos": { plano: "pro", nome: "Pedidos e carrinho no catálogo" },
  "catalogo.reserva": { plano: "pro", nome: "Reserva de estoque e fila de pedidos" },
  "equipe.auditoria": { plano: "pro", nome: "Auditoria" },
  "equipe.papeis": { plano: "scale", nome: "Papéis e permissões personalizados" },
  "equipe.login": { plano: "pro", nome: "Tela de login personalizada" },
  "integ.google_agenda": { plano: "scale", nome: "Google Agenda" },
  "integ.pagamentos": { plano: "scale", nome: "Pagamentos online" },
  "integ.whatsapp": { plano: "scale", nome: "WhatsApp (notificações)" },
  "caixa.por_forma": { plano: "pro", nome: "Fechamento conferindo cada forma de pagamento" },
  "agenda.modulo": { plano: "scale", nome: "Agenda e serviços" },
  "comissoes.modulo": { plano: "scale", nome: "Comissões" },
  "estoque.reposicao": { plano: "pro", nome: "Sugestão de reposição" },
  "estoque.promocoes": { plano: "pro", nome: "Promoções" },
  "estoque.compras": { plano: "pro", nome: "Compras e entrada de mercadoria" },
  "estoque.fornecedores": { plano: "pro", nome: "Fornecedores" },
  "estoque.insumos": { plano: "pro", nome: "Insumos (matéria-prima)" },
  "estoque.perdas": { plano: "scale", nome: "Perdas de estoque" },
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
  return `${NOME_PLANO[planoDoRecurso(recurso)].toUpperCase()}`;
}
