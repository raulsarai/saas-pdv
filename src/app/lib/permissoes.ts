export type Permissao = { modulo: string; ver: boolean; editar: boolean };

export const MODULOS: { chave: string; nome: string; grupo: string }[] = [
  { chave: "dashboard", nome: "Dashboard", grupo: "Visão geral" },
  { chave: "relatorios", nome: "Relatórios", grupo: "Visão geral" },
  { chave: "pdv", nome: "PDV", grupo: "Vendas" },
  { chave: "caixa", nome: "Caixa", grupo: "Vendas" },
  { chave: "clientes", nome: "Clientes", grupo: "Vendas" },
  { chave: "inativos", nome: "Clientes inativos", grupo: "Vendas" },
  { chave: "fidelidade", nome: "Fidelidade", grupo: "Vendas" },
  { chave: "comissoes", nome: "Comissões", grupo: "Vendas" },
  { chave: "pedidos", nome: "Pedidos do catálogo", grupo: "Vendas" },
  { chave: "agenda", nome: "Agenda", grupo: "Agenda" },
  { chave: "servicos", nome: "Serviços", grupo: "Agenda" },
  { chave: "profissionais", nome: "Profissionais", grupo: "Agenda" },
  { chave: "produtos", nome: "Produtos", grupo: "Estoque" },
  { chave: "categorias", nome: "Categorias", grupo: "Estoque" },
  { chave: "insumos", nome: "Insumos", grupo: "Estoque" },
  { chave: "fornecedores", nome: "Fornecedores", grupo: "Estoque" },
  { chave: "compras", nome: "Compras", grupo: "Estoque" },
  { chave: "perdas", nome: "Perdas", grupo: "Estoque" },
  { chave: "promocoes", nome: "Promoções", grupo: "Estoque" },
  { chave: "reposicao", nome: "Reposição", grupo: "Estoque" },
  { chave: "configuracoes", nome: "Configurações", grupo: "Administração" },
  { chave: "equipe", nome: "Equipe", grupo: "Administração" },
  { chave: "papeis", nome: "Papéis e permissões", grupo: "Administração" },
  { chave: "auditoria", nome: "Auditoria", grupo: "Administração" },
  { chave: "seguranca", nome: "Segurança", grupo: "Administração" },
  { chave: "pagamentos", nome: "Pagamentos", grupo: "Administração" },
  { chave: "whatsapp", nome: "WhatsApp", grupo: "Administração" },
];

export const ROTA_MODULO: Record<string, string> = {
  "/dashboard": "dashboard",
  "/relatorios": "relatorios",
  "/pdv": "pdv",
  "/caixa": "caixa",
  "/clientes/inativos": "inativos",
  "/clientes": "clientes",
  "/fidelidade": "fidelidade",
  "/comissoes": "comissoes",
  "/pedidos-catalogo": "pedidos",
  "/agenda/servicos": "servicos",
  "/agenda/profissionais": "profissionais",
  "/agenda": "agenda",
  "/produtos": "produtos",
  "/categorias": "categorias",
  "/insumos": "insumos",
  "/fornecedores": "fornecedores",
  "/compras": "compras",
  "/perdas": "perdas",
  "/promocoes": "promocoes",
  "/reposicao": "reposicao",
  "/configuracoes/equipe": "equipe",
  "/configuracoes/papeis": "papeis",
  "/configuracoes/auditoria": "auditoria",
  "/configuracoes/seguranca": "seguranca",
  "/configuracoes/pagamentos": "pagamentos",
  "/configuracoes/whatsapp": "whatsapp",
  "/configuracoes": "configuracoes",
};

export function moduloDaRota(pathname: string) {
  const chaves = Object.keys(ROTA_MODULO).sort((a, b) => b.length - a.length);
  const achou = chaves.find(
    (rota) => pathname === rota || pathname.startsWith(rota + "/"),
  );
  return achou ? ROTA_MODULO[achou] : null;
}
