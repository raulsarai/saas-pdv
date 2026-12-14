export type Modalidade = "varejo" | "atacado";

export type TipoCompra = "unitario" | "atacado";

export type FormaPagamento =
  | "Dinheiro"
  | "Pix"
  | "Cartão de débito"
  | "Cartão de crédito";

export type CamposAtivos = Record<string, boolean>;

export type Fornecedor = {
  id: string;
  nome: string;
  codigo: string;
  documento: string;
  imagem: string;
  telefone: string;
  email: string;
  contato: string;
  cep: string;
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  observacoes: string;
};

export type Atributo = {
  id: string;
  nome: string;
  opcoes: string[];
};

export type Subcategoria = {
  id: string;
  nome: string;
  imagem: string;
};

export type Categoria = {
  id: string;
  nome: string;
  imagem: string;
  subcategorias: Subcategoria[];
};

export type Variacao = {
  id: string;
  sku: string;
  valores: Record<string, string>;
  quantidade: number;
  estoque: number;
};

export type VinculoFornecedor = {
  fornecedorId: string;
  principal: boolean;
  codigoFornecedor: string;
  ultimoCusto: number | null;
  prazoDias: number | null;
  ativo: boolean;
};

export type Produto = {
  id: string;
  nome: string;
  imagem: string;
  categoriaId: string;
  subcategoriaId: string;
  fornecedorId: string;
  fornecedores?: VinculoFornecedor[];
  insumos?: ConsumoInsumo[];
  custoInsumos?: number;
  ehKit?: boolean;
  kit?: ItemKit[];
  camposAtivos: CamposAtivos;
  tipoCompra: TipoCompra;
  valorTotalCompra: number;
  freteTotal: number;
  embalagemTotal: number;
  taxaCartao: number;
  impostos: number;
  custoFixoRateado: number;
  margemVarejo: number;
  margemAtacado: number;
  precoVendaVarejo: number;
  precoVendaAtacado: number;
  variacoes: Variacao[];
  criadoEm: string;
};

export type Venda = {
  id: string;
  cupomId: string;
  produtoId: string;
  varianteId: string;
  nomeProduto: string;
  rotuloVariacao: string;
  sku: string;
  valores: Record<string, string>;
  categoriaId: string;
  subcategoriaId: string;
  fornecedorId?: string;
  modalidade: Modalidade;
  quantidade: number;
  precoPraticado: number;
  custoUnitario: number;
  percEmbutidos: number;
  data: string;
  formaPagamento: FormaPagamento;
};

export type ItemCarrinho = {
  produtoId: string;
  varianteId: string;
  modalidade: Modalidade;
  quantidade: number;
  precoPraticado: number;
};

export type ItemCupom = {
  nome: string;
  sku: string;
  modalidade: Modalidade;
  quantidade: number;
  precoUnitario: number;
  total: number;
};

export type CancelamentoCupom = {
  motivo: string;
  por: string;
  papel: string;
  em: string;
};

export type Cupom = {
  id: string;
  numero: number;
  dataHora: string;
  cliente: string;
  formaPagamento: FormaPagamento;
  itens: ItemCupom[];
  subtotal: number;
  desconto: number;
  total: number;
  cancelada?: boolean;
  cancelamento?: CancelamentoCupom;
};

export type AvisoCupom = {
  texto: string;
  erro: boolean;
};

export type ItemBarra = {
  chave: string;
  rotulo: string;
  imagem: string;
  valor: number;
};

export const atributosBase: Atributo[] = [
  { id: "cor", nome: "Cor", opcoes: [] },
  { id: "tamanho", nome: "Tamanho", opcoes: [] },
  { id: "sabor", nome: "Sabor", opcoes: [] },
];

export const camposAtivosPadrao: CamposAtivos = {
  categoria: true,
  subcategoria: true,
  imagem: true,
  sku: true,
  fornecedor: true,
  cor: false,
  tamanho: false,
  sabor: false,
};

export const modalidades: { valor: Modalidade; label: string }[] = [
  { valor: "varejo", label: "Varejo" },
  { valor: "atacado", label: "Atacado" },
];

export const formasPagamento: FormaPagamento[] = [
  "Dinheiro",
  "Pix",
  "Cartão de débito",
  "Cartão de crédito",
];

export const storageKeys = {
  produtos: "beleza-produtos-v5",
  vendas: "beleza-vendas-v5",
  cupons: "beleza-cupons-v5",
  categorias: "beleza-categorias-v5",
  atributos: "beleza-atributos-v6",
  fornecedores: "beleza-fornecedores-v6",
  config: "beleza-config-v6",
};

export const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export const classeInput =
  "min-w-0 max-w-full rounded-xl border border-slate-300 px-3 py-2 text-[color:var(--cor-campo,#5e6278)] outline-none placeholder:text-slate-400 focus:border-purple-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";

export function gerarId() {
  return crypto.randomUUID();
}

export function hojeLocal() {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

export function criarCategoriasPadrao(): Categoria[] {
  const modelo: { nome: string; subs: string[] }[] = [
    {
      nome: "Bijuteria",
      subs: ["Colares e correntes", "Brincos", "Anéis", "Pulseiras"],
    },
    {
      nome: "Maquiagem",
      subs: ["Lábios", "Olhos", "Rosto", "Unhas"],
    },
    {
      nome: "Utensílios de beleza",
      subs: ["Presilhas e acessórios", "Pincéis", "Esponjas", "Espelhos"],
    },
  ];

  return modelo.map((categoria) => ({
    id: gerarId(),
    nome: categoria.nome,
    imagem: "",
    subcategorias: categoria.subs.map((nome) => ({
      id: gerarId(),
      nome,
      imagem: "",
    })),
  }));
}

export function criarVariacao(id: string): Variacao {
  return { id, sku: "", valores: {}, quantidade: 1, estoque: 1 };
}

export function criarProdutoVazio(idVariacao: string): Produto {
  return {
    id: "",
    nome: "",
    imagem: "",
    categoriaId: "",
    subcategoriaId: "",
    fornecedorId: "",
    camposAtivos: { ...camposAtivosPadrao },
    tipoCompra: "atacado",
    valorTotalCompra: 0,
    freteTotal: 0,
    embalagemTotal: 0,
    taxaCartao: 3.99,
    impostos: 6,
    custoFixoRateado: 10,
    margemVarejo: 35,
    margemAtacado: 20,
    precoVendaVarejo: 0,
    precoVendaAtacado: 0,
    variacoes: [criarVariacao(idVariacao)],
    criadoEm: "",
  };
}

export function lerImagem(arquivo: File, maximo = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();

    leitor.onload = () => {
      const imagem = new Image();

      imagem.onload = () => {
        const escala = Math.min(
          1,
          maximo / Math.max(imagem.width, imagem.height),
        );
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(imagem.width * escala));
        canvas.height = Math.max(1, Math.round(imagem.height * escala));

        const contexto = canvas.getContext("2d");

        if (!contexto) {
          reject(new Error("Canvas indisponível"));
          return;
        }

        contexto.fillStyle = "#ffffff";
        contexto.fillRect(0, 0, canvas.width, canvas.height);
        contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };

      imagem.onerror = () => reject(new Error("Imagem inválida"));
      imagem.src = String(leitor.result);
    };

    leitor.onerror = () => reject(new Error("Falha na leitura"));
    leitor.readAsDataURL(arquivo);
  });
}

export function quantidadeTotal(produto: Produto) {
  return produto.variacoes.reduce((soma, item) => soma + item.quantidade, 0);
}

export function estoqueTotal(produto: Produto) {
  return produto.variacoes.reduce((soma, item) => soma + item.estoque, 0);
}

export function calcularCustoUnitario(produto: Produto) {
  const quantidade = quantidadeTotal(produto);

  if (quantidade <= 0) return 0;

  return (
    (produto.valorTotalCompra + produto.freteTotal + produto.embalagemTotal) /
      quantidade +
    custoInsumosDoProduto(produto)
  );
}

export function precoProduto(produto: Produto, modalidade: Modalidade) {
  return modalidade === "atacado"
    ? produto.precoVendaAtacado
    : produto.precoVendaVarejo;
}

export function rotuloVariacao(
  produto: Produto,
  variacao: Variacao,
  atributos: Atributo[],
) {
  const partes = atributos
    .filter((atributo) => produto.camposAtivos[atributo.id])
    .map((atributo) => (variacao.valores[atributo.id] ?? "").trim())
    .filter(Boolean);

  return partes.length > 0 ? partes.join(" / ") : "Único";
}

export function calcularPrecificacao(produto: Produto, modalidade: Modalidade) {
  const custoUnitario = calcularCustoUnitario(produto);

  const margem =
    modalidade === "varejo" ? produto.margemVarejo : produto.margemAtacado;

  const precoVenda = precoProduto(produto, modalidade);

  const percentuais =
    produto.taxaCartao + produto.impostos + produto.custoFixoRateado + margem;

  const divisor = 1 - percentuais / 100;

  const precoSugerido = divisor > 0 ? custoUnitario / divisor : 0;

  const markup = custoUnitario > 0 ? precoVenda / custoUnitario : 0;

  const markupPercentual =
    custoUnitario > 0
      ? ((precoVenda - custoUnitario) / custoUnitario) * 100
      : 0;

  const custosEmbutidos =
    precoVenda *
    ((produto.taxaCartao + produto.impostos + produto.custoFixoRateado) / 100);

  const lucroBruto = precoVenda - custoUnitario;

  const lucroLiquido = precoVenda - custoUnitario - custosEmbutidos;

  const margemBruta = precoVenda > 0 ? (lucroBruto / precoVenda) * 100 : 0;

  const margemLiquida = precoVenda > 0 ? (lucroLiquido / precoVenda) * 100 : 0;

  const diferencaPreco = precoVenda - precoSugerido;

  return {
    custoUnitario,
    margem,
    precoVenda,
    precoSugerido,
    markup,
    markupPercentual,
    custosEmbutidos,
    lucroBruto,
    lucroLiquido,
    margemBruta,
    margemLiquida,
    diferencaPreco,
  };
}

export type Periodo = "hoje" | "7d" | "mes" | "tudo";

export const periodos: [Periodo, string][] = [
  ["hoje", "Hoje"],
  ["7d", "7 dias"],
  ["mes", "Mês atual"],
  ["tudo", "Tudo"],
];

export function somarDias(dataIso: string, dias: number) {
  const data = new Date(`${dataIso}T00:00:00`);
  data.setDate(data.getDate() + dias);

  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");

  return `${data.getFullYear()}-${mes}-${dia}`;
}

export function formatarDataCurta(dataIso: string) {
  return `${dataIso.slice(8, 10)}/${dataIso.slice(5, 7)}/${dataIso.slice(0, 4)}`;
}

export function horaAgora() {
  return new Date().toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export type Configuracoes = {
  empresa: {
    nome: string;
    razaoSocial: string;
    documento: string;
    slogan: string;
    telefone: string;
    email: string;
    site: string;
    instagram: string;
    logo: string;
    cep: string;
    rua: string;
    numero: string;
    bairro: string;
    cidade: string;
    uf: string;
  };
  comercial: {
    taxaCartao: number;
    impostos: number;
    custoFixoRateado: number;
    margemVarejo: number;
    margemAtacado: number;
    estoqueBaixo: number;
    descontoMaximo: number;
  descontoFuncionario: { funcionario: number; gerente: number; owner: number };
    gerenteAutorizaCortesia: boolean;
    gerenteConfiguraDescontoFuncionario: boolean;
    gerentePodeBaixarPerdas: boolean;
    gerentePodeCancelarVenda: boolean;
    funcionarioPodeCancelarVenda: boolean;
    funcionarioPodeFecharCaixa: boolean;
    metaMensal: number;
    vendaVarejo: boolean;
    vendaAtacado: boolean;
    formaPagamentoPadrao: FormaPagamento;
    formasAtivas: Record<string, boolean>;
    exigirCliente: boolean;
  };
  cupom: {
    titulo: string;
    rodape: string;
    mostrarLogo: boolean;
    mostrarEmpresa: boolean;
    mostrarAvisoFiscal: boolean;
  };
  aparencia: {
    cores: Record<string, string>;
    corTextoCampos: string;
    corFundo: string;
    cabecalhoGradiente: boolean;
    cantos: "reto" | "padrao" | "arredondado";
  };
};

export const configuracoesPadrao: Configuracoes = {
  empresa: {
    nome: "Minha Loja de Beleza",
    razaoSocial: "",
    documento: "",
    slogan: "Precificação, estoque e vendas em um só lugar",
    telefone: "",
    email: "",
    site: "",
    instagram: "",
    logo: "",
    cep: "",
    rua: "",
    numero: "",
    bairro: "",
    cidade: "",
    uf: "",
  },
  comercial: {
    taxaCartao: 3.99,
    impostos: 6,
    custoFixoRateado: 10,
    margemVarejo: 35,
    margemAtacado: 20,
    estoqueBaixo: 2,
    descontoMaximo: 100,
    descontoFuncionario: { funcionario: 30, gerente: 50, owner: 100 },
    gerenteAutorizaCortesia: true,
    gerenteConfiguraDescontoFuncionario: false,
    gerentePodeBaixarPerdas: true,
    gerentePodeCancelarVenda: true,
    funcionarioPodeCancelarVenda: false,
    funcionarioPodeFecharCaixa: true,
    metaMensal: 0,
    vendaVarejo: true,
    vendaAtacado: true,
    formaPagamentoPadrao: "Pix",
    formasAtivas: {
      Dinheiro: true,
      Pix: true,
      "Cartão de débito": true,
      "Cartão de crédito": true,
    },
    exigirCliente: false,
  },
  cupom: {
    titulo: "CUPOM DE VENDA",
    rodape: "Obrigado pela preferência!\nVolte sempre",
    mostrarLogo: true,
    mostrarEmpresa: true,
    mostrarAvisoFiscal: true,
  },
  aparencia: {
    cores: {},
    corTextoCampos: "#5e6278",
    corFundo: "",
    cabecalhoGradiente: true,
    cantos: "padrao",
  },
};

export function mesclarConfiguracoes(
  salvo: Partial<Configuracoes> | null,
): Configuracoes {
  const base = configuracoesPadrao;

  if (!salvo) return base;

  const comercial = {
    ...base.comercial,
    ...salvo.comercial,
    formasAtivas: {
      ...base.comercial.formasAtivas,
      ...salvo.comercial?.formasAtivas,
    },
  };

  if (!comercial.vendaVarejo && !comercial.vendaAtacado) {
    comercial.vendaVarejo = true;
  }

  return {
    empresa: { ...base.empresa, ...salvo.empresa },
    comercial,
    cupom: { ...base.cupom, ...salvo.cupom },
    aparencia: {
      ...base.aparencia,
      ...salvo.aparencia,
      cores: { ...salvo.aparencia?.cores },
    },
  };
}

export const familiasCor: {
  id: string;
  nome: string;
  descricao: string;
  tons: number[];
  cores: Record<number, string>;
}[] = [
  {
    id: "purple",
    nome: "Primária",
    descricao: "Botões, aba ativa, seleções e destaques principais",
    tons: [50, 100, 200, 300, 500, 600, 700, 800],
    cores: {
      50: "#faf5ff",
      100: "#f3e8ff",
      200: "#e9d5ff",
      300: "#d8b4fe",
      500: "#a855f7",
      600: "#9333ea",
      700: "#7e22ce",
      800: "#6b21a8",
    },
  },
  {
    id: "fuchsia",
    nome: "Secundária",
    descricao: "Cabeçalho, barras dos gráficos e seção de venda",
    tons: [50, 100, 500, 600, 700, 800],
    cores: {
      50: "#fdf4ff",
      100: "#fae8ff",
      500: "#d946ef",
      600: "#c026d3",
      700: "#a21caf",
      800: "#86198f",
    },
  },
  {
    id: "sky",
    nome: "Seção Compra",
    descricao: "Bloco de compra, variações e opções dos atributos",
    tons: [50, 100, 200, 300, 500, 700, 800],
    cores: {
      50: "#f0f9ff",
      100: "#e0f2fe",
      200: "#bae6fd",
      300: "#7dd3fc",
      500: "#0ea5e9",
      700: "#0369a1",
      800: "#075985",
    },
  },
  {
    id: "emerald",
    nome: "Lucro e sucesso",
    descricao: "Valores positivos, botão de finalizar venda e confirmações",
    tons: [50, 600, 700, 800],
    cores: { 50: "#ecfdf5", 600: "#059669", 700: "#047857", 800: "#065f46" },
  },
  {
    id: "rose",
    nome: "Prejuízo e exclusão",
    descricao: "Valores negativos, erros e botões de excluir",
    tons: [50, 100, 200, 600, 700],
    cores: {
      50: "#fff1f2",
      100: "#ffe4e6",
      200: "#fecdd3",
      600: "#e11d48",
      700: "#be123c",
    },
  },
  {
    id: "amber",
    nome: "Alertas",
    descricao: "Estoque baixo e avisos",
    tons: [50, 100, 200, 800],
    cores: { 50: "#fffbeb", 100: "#fef3c7", 200: "#fde68a", 800: "#92400e" },
  },
  {
    id: "slate",
    nome: "Neutros",
    descricao: "Textos, bordas, fundos de campos e tabelas",
    tons: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900],
    cores: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
];

export const rotuloTom: Record<number, string> = {
  50: "Fundo muito claro",
  100: "Fundo claro e selos",
  200: "Bordas e anéis claros",
  300: "Bordas de destaque",
  400: "Textos de apoio e placeholders",
  500: "Tom intermediário",
  600: "Cor principal",
  700: "Hover e tom escuro",
  800: "Textos de destaque",
  900: "Títulos e textos fortes",
};

export const presetsCor: { nome: string; primaria: string; secundaria: string }[] = [
  { nome: "Roxo (padrão)", primaria: "", secundaria: "" },
  { nome: "Azul", primaria: "#2563eb", secundaria: "#0891b2" },
  { nome: "Verde", primaria: "#059669", secundaria: "#65a30d" },
  { nome: "Rosa", primaria: "#db2777", secundaria: "#f43f5e" },
  { nome: "Laranja", primaria: "#ea580c", secundaria: "#d97706" },
  { nome: "Grafite", primaria: "#334155", secundaria: "#64748b" },
];

export function hexParaHsl(hex: string): [number, number, number] {
  const limpo = hex.replace("#", "");
  const r = parseInt(limpo.slice(0, 2), 16) / 255;
  const g = parseInt(limpo.slice(2, 4), 16) / 255;
  const b = parseInt(limpo.slice(4, 6), 16) / 255;
  const maximo = Math.max(r, g, b);
  const minimo = Math.min(r, g, b);
  const luz = (maximo + minimo) / 2;
  let matiz = 0;
  let saturacao = 0;

  if (maximo !== minimo) {
    const delta = maximo - minimo;
    saturacao =
      luz > 0.5 ? delta / (2 - maximo - minimo) : delta / (maximo + minimo);

    if (maximo === r) matiz = (g - b) / delta + (g < b ? 6 : 0);
    else if (maximo === g) matiz = (b - r) / delta + 2;
    else matiz = (r - g) / delta + 4;

    matiz *= 60;
  }

  return [matiz, saturacao * 100, luz * 100];
}

export function hslParaHex(matiz: number, saturacao: number, luz: number) {
  const s = saturacao / 100;
  const l = luz / 100;
  const k = (n: number) => (n + matiz / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, "0");

  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

export function gerarEscala(familia: string, tons: number[], hexBase: string) {
  const [matiz, saturacao, luzBase] = hexParaHsl(hexBase);
  const claros: Record<number, number> = {
    50: 0.95,
    100: 0.9,
    200: 0.78,
    300: 0.55,
    400: 0.3,
    500: 0.12,
  };
  const escuros: Record<number, number> = { 700: 0.85, 800: 0.7, 900: 0.55 };
  const resultado: Record<string, string> = {};

  tons.forEach((tom) => {
    if (tom === 600) {
      resultado[`${familia}-${tom}`] = hexBase.toLowerCase();
    } else if (tom < 600) {
      const luz = luzBase + (97 - luzBase) * (claros[tom] ?? 0.5);
      resultado[`${familia}-${tom}`] = hslParaHex(matiz, saturacao, luz);
    } else {
      const luz = luzBase * (escuros[tom] ?? 0.7);
      resultado[`${familia}-${tom}`] = hslParaHex(matiz, saturacao, luz);
    }
  });

  return resultado;
}

export function formatarDocumento(valor: string) {
  const digitos = valor.replace(/\D/g, "").slice(0, 14);

  if (digitos.length <= 11) {
    return digitos
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }

  return digitos
    .replace(/(\d{2})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

export const cupomExemplo: Cupom = {
  id: "exemplo",
  numero: 1,
  dataHora: "2026-01-15T14:30:00.000Z",
  cliente: "Maria Silva",
  formaPagamento: "Pix",
  itens: [
    {
      nome: "Corrente - Prata",
      sku: "COR-001",
      modalidade: "varejo",
      quantidade: 2,
      precoUnitario: 39.9,
      total: 79.8,
    },
    {
      nome: "Brilho labial - Morango",
      sku: "BRI-014",
      modalidade: "varejo",
      quantidade: 1,
      precoUnitario: 24.9,
      total: 24.9,
    },
  ],
  subtotal: 104.7,
  desconto: 4.7,
  total: 100,
};

export function criarFornecedorVazio(): Fornecedor {
  return {
    id: "",
    nome: "",
    codigo: "",
    documento: "",
    imagem: "",
    telefone: "",
    email: "",
    contato: "",
    cep: "",
    rua: "",
    numero: "",
    bairro: "",
    cidade: "",
    uf: "",
    observacoes: "",
  };
}

export function formatarTelefone(valor: string) {
  const digitos = valor.replace(/\D/g, "").slice(0, 11);

  if (digitos.length === 0) return "";
  if (digitos.length <= 2) return `(${digitos}`;
  if (digitos.length <= 6)
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  if (digitos.length <= 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  }

  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}

export function formatarCep(valor: string) {
  const digitos = valor.replace(/\D/g, "").slice(0, 8);

  return digitos.length > 5
    ? `${digitos.slice(0, 5)}-${digitos.slice(5)}`
    : digitos;
}

export function resumoEndereco(fornecedor: Fornecedor) {
  const linha1 = [fornecedor.rua, fornecedor.numero].filter(Boolean).join(", ");
  const linha2 = [
    fornecedor.bairro,
    [fornecedor.cidade, fornecedor.uf].filter(Boolean).join("/"),
  ]
    .filter(Boolean)
    .join(" - ");

  return [linha1, linha2, fornecedor.cep].filter(Boolean).join(" • ");
}

export function vinculosDoProduto(produto: Produto): VinculoFornecedor[] {
  if (produto.fornecedores) return produto.fornecedores;

  return produto.fornecedorId
    ? [
        {
          fornecedorId: produto.fornecedorId,
          principal: true,
          codigoFornecedor: "",
          ultimoCusto: null,
          prazoDias: null,
          ativo: true,
        },
      ]
    : [];
}

export type Insumo = {
  id: string;
  nome: string;
  unidade: string;
  precoEmbalagem: number;
  qtdEmbalagem: number;
  ativo: boolean;
  observacoes: string;
};

export type ConsumoInsumo = {
  insumoId: string;
  quantidade: number;
};

export function custoUnitarioInsumo(insumo: Insumo) {
  return insumo.qtdEmbalagem > 0 ? insumo.precoEmbalagem / insumo.qtdEmbalagem : 0;
}

let registroInsumos: Insumo[] | null = null;

export function registrarInsumos(lista: Insumo[] | null) {
  registroInsumos = lista;
}

export function custoInsumosDoProduto(produto: Produto) {
  if (registroInsumos && produto.insumos) {
    const mapa = new Map(registroInsumos.map((item) => [item.id, item] as const));

    return produto.insumos.reduce((soma, consumo) => {
      const insumo = mapa.get(consumo.insumoId);

      return soma + (insumo ? consumo.quantidade * custoUnitarioInsumo(insumo) : 0);
    }, 0);
  }

  return produto.custoInsumos ?? 0;
}

export type ItemKit = {
  varianteId: string;
  quantidade: number;
};
