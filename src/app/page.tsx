"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toBlob } from "html-to-image";
import CampoNumero from "./components/CampoNumero";
import ConfiguracaoLogin from "./components/ConfiguracaoLogin";
import { confirmarSenhaSessao } from "./lib/autenticacao";

type Modalidade = "varejo" | "atacado";
type TipoCompra = "unitario" | "atacado";
type FormaPagamento =
  | "Dinheiro"
  | "Pix"
  | "Cartão de débito"
  | "Cartão de crédito";
type CamposAtivos = Record<string, boolean>;

type Fornecedor = {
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

type Atributo = {
  id: string;
  nome: string;
  opcoes: string[];
};

type Subcategoria = {
  id: string;
  nome: string;
  imagem: string;
};

type Categoria = {
  id: string;
  nome: string;
  imagem: string;
  subcategorias: Subcategoria[];
};

type Variacao = {
  id: string;
  sku: string;
  valores: Record<string, string>;
  quantidade: number;
  estoque: number;
};

type Produto = {
  id: string;
  nome: string;
  imagem: string;
  categoriaId: string;
  subcategoriaId: string;
  fornecedorId: string;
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

type Venda = {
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

type ItemCarrinho = {
  produtoId: string;
  varianteId: string;
  modalidade: Modalidade;
  quantidade: number;
  precoPraticado: number;
};

type ItemCupom = {
  nome: string;
  sku: string;
  modalidade: Modalidade;
  quantidade: number;
  precoUnitario: number;
  total: number;
};

type Cupom = {
  id: string;
  numero: number;
  dataHora: string;
  cliente: string;
  formaPagamento: FormaPagamento;
  itens: ItemCupom[];
  subtotal: number;
  desconto: number;
  total: number;
};

type AvisoCupom = {
  texto: string;
  erro: boolean;
};

type ItemBarra = {
  chave: string;
  rotulo: string;
  imagem: string;
  valor: number;
};

const atributosBase: Atributo[] = [
  { id: "cor", nome: "Cor", opcoes: [] },
  { id: "tamanho", nome: "Tamanho", opcoes: [] },
  { id: "sabor", nome: "Sabor", opcoes: [] },
];

const camposAtivosPadrao: CamposAtivos = {
  categoria: true,
  subcategoria: true,
  imagem: true,
  sku: true,
  fornecedor: true,
  cor: false,
  tamanho: false,
  sabor: false,
};

const modalidades: { valor: Modalidade; label: string }[] = [
  { valor: "varejo", label: "Varejo" },
  { valor: "atacado", label: "Atacado" },
];

const formasPagamento: FormaPagamento[] = [
  "Dinheiro",
  "Pix",
  "Cartão de débito",
  "Cartão de crédito",
];

const storageKeys = {
  produtos: "beleza-produtos-v5",
  vendas: "beleza-vendas-v5",
  cupons: "beleza-cupons-v5",
  categorias: "beleza-categorias-v5",
  atributos: "beleza-atributos-v6",
  fornecedores: "beleza-fornecedores-v6",
  config: "beleza-config-v6",
};

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const classeInput =
  "min-w-0 max-w-full rounded-xl border border-slate-300 px-3 py-2 text-[color:var(--cor-campo,#5e6278)] outline-none placeholder:text-slate-400 focus:border-purple-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";

function gerarId() {
  return crypto.randomUUID();
}

function hojeLocal() {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function criarCategoriasPadrao(): Categoria[] {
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

function criarVariacao(id: string): Variacao {
  return { id, sku: "", valores: {}, quantidade: 1, estoque: 1 };
}

function criarProdutoVazio(idVariacao: string): Produto {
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

function lerImagem(arquivo: File, maximo = 480): Promise<string> {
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

function quantidadeTotal(produto: Produto) {
  return produto.variacoes.reduce((soma, item) => soma + item.quantidade, 0);
}

function estoqueTotal(produto: Produto) {
  return produto.variacoes.reduce((soma, item) => soma + item.estoque, 0);
}

function calcularCustoUnitario(produto: Produto) {
  const quantidade = quantidadeTotal(produto);

  if (quantidade <= 0) return 0;

  return (
    (produto.valorTotalCompra + produto.freteTotal + produto.embalagemTotal) /
    quantidade
  );
}

function precoProduto(produto: Produto, modalidade: Modalidade) {
  return modalidade === "atacado"
    ? produto.precoVendaAtacado
    : produto.precoVendaVarejo;
}

function rotuloVariacao(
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

function calcularPrecificacao(produto: Produto, modalidade: Modalidade) {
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

function Campo({
  rotulo,
  children,
  className = "",
}: {
  rotulo: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label
      className={`grid min-w-0 gap-1 text-sm font-medium text-slate-700 ${className}`}
    >
      {rotulo}
      {children}
    </label>
  );
}

function Caixa({
  rotulo,
  marcado,
  aoAlterar,
}: {
  rotulo: string;
  marcado: boolean;
  aoAlterar: (valor: boolean) => void;
}) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition ${
        marcado
          ? "border-purple-300 bg-purple-50 text-purple-800"
          : "border-slate-200 text-slate-600 hover:bg-slate-50"
      }`}
    >
      <input
        type="checkbox"
        checked={marcado}
        onChange={(evento) => aoAlterar(evento.target.checked)}
        className="h-4 w-4 accent-purple-600"
      />
      {rotulo}
    </label>
  );
}

function Miniatura({
  src,
  nome,
  className = "h-10 w-10",
}: {
  src: string;
  nome: string;
  className?: string;
}) {
  const arredondado = className.includes("rounded") ? "" : "rounded-lg";

  if (src) {
    return (
      <img
        src={src}
        alt={nome}
        className={`${className} ${arredondado} shrink-0 object-cover`}
      />
    );
  }

  return (
    <div
      className={`${className} ${arredondado} flex shrink-0 items-center justify-center bg-purple-100 text-sm font-bold text-purple-700`}
    >
      {nome.charAt(0).toUpperCase() || "?"}
    </div>
  );
}

function ImagemUpload({
  valor,
  aoAlterar,
  desabilitado = false,
  tamanho = "h-20 w-20",
}: {
  valor: string;
  aoAlterar: (valor: string) => void;
  desabilitado?: boolean;
  tamanho?: string;
}) {
  const [erro, setErro] = useState("");

  async function selecionar(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";

    if (!arquivo) return;

    try {
      setErro("");
      aoAlterar(await lerImagem(arquivo));
    } catch {
      setErro("Imagem inválida.");
    }
  }

  return (
    <div
      className={`flex items-center gap-3 ${desabilitado ? "opacity-50" : ""}`}
    >
      <div
        className={`${tamanho} flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50`}
      >
        {valor ? (
          <img src={valor} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="px-1 text-center text-[10px] text-slate-400">
            Sem imagem
          </span>
        )}
      </div>

      <div className="grid gap-1">
        <label
          className={`rounded-lg bg-slate-100 px-3 py-1 text-center text-xs font-semibold text-slate-700 ${
            desabilitado
              ? "cursor-not-allowed"
              : "cursor-pointer hover:bg-slate-200"
          }`}
        >
          Enviar imagem
          <input
            type="file"
            accept="image/*"
            disabled={desabilitado}
            onChange={selecionar}
            className="hidden"
          />
        </label>

        {valor && !desabilitado ? (
          <button
            type="button"
            onClick={() => aoAlterar("")}
            className="rounded-lg bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            Remover
          </button>
        ) : null}

        {erro ? <span className="text-xs text-rose-600">{erro}</span> : null}
      </div>
    </div>
  );
}

function Card({
  titulo,
  valor,
  destaque,
  descricao,
}: {
  titulo: string;
  valor: string;
  destaque?: "positivo" | "negativo" | "neutro";
  descricao?: string;
}) {
  const cor =
    destaque === "positivo"
      ? "text-emerald-600"
      : destaque === "negativo"
        ? "text-rose-600"
        : "text-slate-900";

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{titulo}</p>
      <p className={`mt-2 break-words text-xl font-bold sm:text-2xl ${cor}`}>
        {valor}
      </p>
      {descricao ? (
        <p className="mt-1 text-xs text-slate-500">{descricao}</p>
      ) : null}
    </div>
  );
}

function BarraLista({ itens, vazio }: { itens: ItemBarra[]; vazio: string }) {
  if (itens.length === 0) {
    return <p className="mt-4 text-sm text-slate-500">{vazio}</p>;
  }

  const maior = Math.max(...itens.map((item) => item.valor));

  return (
    <div className="mt-5 space-y-4">
      {itens.map((item) => (
        <div key={item.chave} className="flex items-center gap-3">
          <Miniatura src={item.imagem} nome={item.rotulo} />
          <div className="min-w-0 flex-1">
            <div className="flex justify-between gap-2 text-sm font-medium text-slate-700">
              <span className="truncate">{item.rotulo}</span>
              <span className="shrink-0">{brl.format(item.valor)}</span>
            </div>
            <div className="mt-2 h-3 rounded-full bg-slate-100">
              <div
                className="h-3 rounded-full bg-gradient-to-r from-fuchsia-500 to-purple-600"
                style={{
                  width: `${maior > 0 ? (item.valor / maior) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

type Configuracoes = {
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

const configuracoesPadrao: Configuracoes = {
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

function mesclarConfiguracoes(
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

const familiasCor: {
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

const rotuloTom: Record<number, string> = {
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

const presetsCor: { nome: string; primaria: string; secundaria: string }[] = [
  { nome: "Roxo (padrão)", primaria: "", secundaria: "" },
  { nome: "Azul", primaria: "#2563eb", secundaria: "#0891b2" },
  { nome: "Verde", primaria: "#059669", secundaria: "#65a30d" },
  { nome: "Rosa", primaria: "#db2777", secundaria: "#f43f5e" },
  { nome: "Laranja", primaria: "#ea580c", secundaria: "#d97706" },
  { nome: "Grafite", primaria: "#334155", secundaria: "#64748b" },
];

function hexParaHsl(hex: string): [number, number, number] {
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

function hslParaHex(matiz: number, saturacao: number, luz: number) {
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

function gerarEscala(familia: string, tons: number[], hexBase: string) {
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

function formatarDocumento(valor: string) {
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

const cupomExemplo: Cupom = {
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

function criarFornecedorVazio(): Fornecedor {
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

function formatarTelefone(valor: string) {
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

function formatarCep(valor: string) {
  const digitos = valor.replace(/\D/g, "").slice(0, 8);

  return digitos.length > 5
    ? `${digitos.slice(0, 5)}-${digitos.slice(5)}`
    : digitos;
}

function resumoEndereco(fornecedor: Fornecedor) {
  const linha1 = [fornecedor.rua, fornecedor.numero].filter(Boolean).join(", ");
  const linha2 = [
    fornecedor.bairro,
    [fornecedor.cidade, fornecedor.uf].filter(Boolean).join("/"),
  ]
    .filter(Boolean)
    .join(" - ");

  return [linha1, linha2, fornecedor.cep].filter(Boolean).join(" • ");
}

function EditorOpcoes({
  atributo,
  valor,
  aoAlterarValor,
  aoAdicionar,
  aoExcluir,
}: {
  atributo: Atributo;
  valor: string;
  aoAlterarValor: (valor: string) => void;
  aoAdicionar: () => void;
  aoExcluir: (opcao: string) => void;
}) {
  const exemplos: Record<string, string> = {
    cor: "Amarelo, Azul, Vermelho",
    tamanho: "P, M, G",
    sabor: "Morango, Uva, Menta",
  };

  return (
    <div>
      <div className="flex flex-wrap gap-1">
        {atributo.opcoes.length === 0 ? (
          <span className="text-xs text-slate-400">
            Nenhuma opção cadastrada.
          </span>
        ) : (
          atributo.opcoes.map((opcao) => (
            <span
              key={opcao}
              className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
            >
              {opcao}
              <button
                type="button"
                onClick={() => aoExcluir(opcao)}
                className="text-slate-400 hover:text-rose-600"
              >
                ✕
              </button>
            </span>
          ))
        )}
      </div>

      <div className="mt-2 flex gap-2">
        <input
          value={valor}
          onChange={(evento) => aoAlterarValor(evento.target.value)}
          onKeyDown={(evento) => {
            if (evento.key === "Enter") {
              evento.preventDefault();
              aoAdicionar();
            }
          }}
          className={`${classeInput} min-w-0 flex-1`}
          placeholder={`Ex.: ${exemplos[atributo.id] ?? "Opção 1, Opção 2"}`}
        />
        <button
          type="button"
          onClick={aoAdicionar}
          className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
        >
          Adicionar
        </button>
      </div>
    </div>
  );
}

function ListaRolavel({ children }: { children: React.ReactNode }) {
  const referencia = useRef<HTMLDivElement>(null);
  const [restantes, setRestantes] = useState(0);

  const calcular = useCallback(() => {
    const elemento = referencia.current;

    if (!elemento) return;

    const limite = elemento.scrollTop + elemento.clientHeight;
    let quantidade = 0;

    Array.from(elemento.children).forEach((filho) => {
      const item = filho as HTMLElement;

      if (item.offsetTop + item.offsetHeight > limite + 2) quantidade += 1;
    });

    setRestantes(quantidade);
  }, []);

  useEffect(() => {
    calcular();

    const elemento = referencia.current;

    if (!elemento || typeof ResizeObserver === "undefined") return;

    const observador = new ResizeObserver(calcular);
    observador.observe(elemento);
    Array.from(elemento.children).forEach((filho) => observador.observe(filho));

    return () => observador.disconnect();
  }, [calcular, children]);

  return (
    <div className="relative mt-4 min-h-0 flex-1">
      <div
        ref={referencia}
        onScroll={calcular}
        className="relative h-full space-y-4 overflow-y-auto pr-3"
      >
        {children}
      </div>

      {restantes > 0 ? (
        <span
          title={`${restantes} item(ns) abaixo`}
          className="pointer-events-none absolute bottom-2 right-5 flex h-6 min-w-6 items-center justify-center rounded-full bg-purple-600 px-1.5 text-xs font-bold text-white shadow-lg"
        >
          {restantes}
        </span>
      ) : null}
    </div>
  );
}

function CupomVisual({
  cupom,
  config,
  semId = false,
}: {
  cupom: Cupom;
  config: Configuracoes;
  semId?: boolean;
}) {
  const empresa = config.empresa;

  const enderecoEmpresa = [
    [empresa.rua, empresa.numero].filter(Boolean).join(", "),
    [empresa.bairro, [empresa.cidade, empresa.uf].filter(Boolean).join("/")]
      .filter(Boolean)
      .join(" - "),
  ]
    .filter(Boolean)
    .join(" • ");

  return (
    <div
      id={semId ? undefined : "cupom-imagem"}
      className="mx-auto w-[320px] bg-white p-4 font-mono text-[12px] leading-5 text-black"
    >
      <div className="text-center">
        {config.cupom.mostrarLogo && empresa.logo ? (
          <img
            src={empresa.logo}
            alt={empresa.nome}
            className="mx-auto mb-2 h-14 w-auto max-w-[200px] object-contain"
          />
        ) : null}

        {config.cupom.mostrarEmpresa ? (
          <>
            <p className="font-bold">{empresa.nome}</p>
            {empresa.documento ? <p>CNPJ/CPF: {empresa.documento}</p> : null}
            {enderecoEmpresa ? <p>{enderecoEmpresa}</p> : null}
            {empresa.telefone ? <p>Tel: {empresa.telefone}</p> : null}
          </>
        ) : null}

        <p className="mt-1 font-bold">{config.cupom.titulo}</p>
        {config.cupom.mostrarAvisoFiscal ? (
          <p>*** SEM VALOR FISCAL ***</p>
        ) : null}
      </div>

      <div className="my-2 border-t border-dashed border-black" />

      <p>CUPOM Nº: {String(cupom.numero).padStart(6, "0")}</p>
      <p>DATA: {new Date(cupom.dataHora).toLocaleString("pt-BR")}</p>
      {cupom.cliente ? <p>CLIENTE: {cupom.cliente}</p> : null}

      <div className="my-2 border-t border-dashed border-black" />

      <div className="grid grid-cols-[18px_1fr_auto] gap-x-2 font-bold">
        <span>#</span>
        <span>DESCRIÇÃO</span>
        <span className="text-right">TOTAL</span>
      </div>

      {cupom.itens.map((item, indice) => (
        <div key={`${item.nome}-${indice}`} className="mt-1">
          <div className="grid grid-cols-[18px_1fr_auto] gap-x-2">
            <span>{indice + 1}</span>
            <span className="break-words">{item.nome}</span>
            <span className="text-right">{brl.format(item.total)}</span>
          </div>
          {item.sku ? (
            <p className="pl-6 text-[11px]">SKU: {item.sku}</p>
          ) : null}
          <p className="pl-6 text-[11px]">
            {item.quantidade} UN x {brl.format(item.precoUnitario)} (
            {item.modalidade})
          </p>
        </div>
      ))}

      <div className="my-2 border-t border-dashed border-black" />

      <div className="flex justify-between">
        <span>SUBTOTAL</span>
        <span>{brl.format(cupom.subtotal)}</span>
      </div>

      {cupom.desconto > 0 ? (
        <div className="flex justify-between">
          <span>DESCONTO</span>
          <span>-{brl.format(cupom.desconto)}</span>
        </div>
      ) : null}

      <div className="flex justify-between text-sm font-bold">
        <span>TOTAL R$</span>
        <span>{brl.format(cupom.total)}</span>
      </div>

      <div className="flex justify-between">
        <span>PAGAMENTO</span>
        <span>{cupom.formaPagamento}</span>
      </div>

      <div className="my-2 border-t border-dashed border-black" />

      <p className="whitespace-pre-line text-center">{config.cupom.rodape}</p>
    </div>
  );
}

export default function PaginaPrecificacaoBeleza() {
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [vendas, setVendas] = useState<Venda[]>([]);
  const [cupons, setCupons] = useState<Cupom[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [fornecedorForm, setFornecedorForm] =
    useState<Fornecedor>(criarFornecedorVazio);
  const [erroFornecedor, setErroFornecedor] = useState("");
  const [buscaFornecedor, setBuscaFornecedor] = useState("");
  const [config, setConfig] = useState<Configuracoes>(configuracoesPadrao);
  const [secaoConfig, setSecaoConfig] = useState<
    "empresa" | "comercial" | "cupom" | "aparencia" | "login" | "dados"
  >("empresa");
  const [mensagemDados, setMensagemDados] = useState("");
  const [modoCaixa, setModoCaixa] = useState(false);
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);
  const [senhaSaida, setSenhaSaida] = useState("");
  const [erroSaida, setErroSaida] = useState("");
  const [verificandoSenha, setVerificandoSenha] = useState(false);
  const [mesAtual, setMesAtual] = useState("");
  const [atributos, setAtributos] = useState<Atributo[]>(atributosBase);
  const [carregado, setCarregado] = useState(false);
  const [erroArmazenamento, setErroArmazenamento] = useState("");
  const [aba, setAba] = useState<
    | "produtos"
    | "categorias"
    | "fornecedores"
    | "pdv"
    | "dashboard"
    | "configuracoes"
  >("dashboard");

  const [produto, setProduto] = useState<Produto>(() =>
    criarProdutoVazio("variacao-inicial"),
  );
  const [erroProduto, setErroProduto] = useState("");
  const [modalidadeAnalise, setModalidadeAnalise] =
    useState<Modalidade>("varejo");

  const [novaCategoria, setNovaCategoria] = useState({ nome: "", imagem: "" });
  const [rascunhoSub, setRascunhoSub] = useState<
    Record<string, { nome: string; imagem: string }>
  >({});
  const [novoAtributo, setNovoAtributo] = useState("");
  const [novaOpcao, setNovaOpcao] = useState<Record<string, string>>({});

  const [busca, setBusca] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState("");
  const [filtroSub, setFiltroSub] = useState("");
  const [itemPdv, setItemPdv] = useState<ItemCarrinho>({
    produtoId: "",
    varianteId: "",
    modalidade: "varejo",
    quantidade: 1,
    precoPraticado: 0,
  });
  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([]);
  const [cliente, setCliente] = useState("");
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>("Pix");
  const [desconto, setDesconto] = useState(0);
  const [erroPdv, setErroPdv] = useState("");
  const [cupomAberto, setCupomAberto] = useState<Cupom | null>(null);
  const [copiandoImagem, setCopiandoImagem] = useState(false);
  const [avisoCupom, setAvisoCupom] = useState<AvisoCupom | null>(null);

  const todosAtributos = atributos;

  useEffect(() => {
    const produtosSalvos = localStorage.getItem(storageKeys.produtos);
    const vendasSalvas = localStorage.getItem(storageKeys.vendas);
    const cuponsSalvos = localStorage.getItem(storageKeys.cupons);
    const categoriasSalvas = localStorage.getItem(storageKeys.categorias);
    const atributosSalvos = localStorage.getItem(storageKeys.atributos);
    const fornecedoresSalvos = localStorage.getItem(storageKeys.fornecedores);
    const configSalva = localStorage.getItem(storageKeys.config);

    if (produtosSalvos) setProdutos(JSON.parse(produtosSalvos));
    if (vendasSalvas) setVendas(JSON.parse(vendasSalvas));
    if (cuponsSalvos) setCupons(JSON.parse(cuponsSalvos));
    if (atributosSalvos) setAtributos(JSON.parse(atributosSalvos));
    if (fornecedoresSalvos) setFornecedores(JSON.parse(fornecedoresSalvos));
    if (configSalva) {
      const configCarregada = mesclarConfiguracoes(JSON.parse(configSalva));
      setConfig(configCarregada);
      setFormaPagamento(configCarregada.comercial.formaPagamentoPadrao);
    }
    setMesAtual(hojeLocal().slice(0, 7));

    setCategorias(
      categoriasSalvas ? JSON.parse(categoriasSalvas) : criarCategoriasPadrao(),
    );

    setCarregado(true);
  }, []);

  useEffect(() => {
    if (!carregado) return;

    try {
      localStorage.setItem(storageKeys.produtos, JSON.stringify(produtos));
      localStorage.setItem(storageKeys.vendas, JSON.stringify(vendas));
      localStorage.setItem(storageKeys.cupons, JSON.stringify(cupons));
      localStorage.setItem(storageKeys.categorias, JSON.stringify(categorias));
      localStorage.setItem(storageKeys.atributos, JSON.stringify(atributos));
      localStorage.setItem(
        storageKeys.fornecedores,
        JSON.stringify(fornecedores),
      );
      localStorage.setItem(storageKeys.config, JSON.stringify(config));
      setErroArmazenamento("");
    } catch {
      setErroArmazenamento(
        "O armazenamento do navegador está cheio. Remova imagens grandes ou produtos antigos.",
      );
    }
  }, [
    carregado,
    produtos,
    vendas,
    cupons,
    categorias,
    atributos,
    fornecedores,
    config,
  ]);

  const varejoAtivo = config.comercial.vendaVarejo;
  const atacadoAtivo = config.comercial.vendaAtacado;

  const modalidadesAtivas = modalidades.filter((item) =>
    item.valor === "varejo" ? varejoAtivo : atacadoAtivo,
  );

  useEffect(() => {
    const primeira: Modalidade = varejoAtivo ? "varejo" : "atacado";

    setModalidadeAnalise((atual) =>
      (atual === "varejo" ? varejoAtivo : atacadoAtivo) ? atual : primeira,
    );

    setItemPdv((atual) => {
      if (atual.modalidade === "varejo" ? varejoAtivo : atacadoAtivo) {
        return atual;
      }

      const produtoAtual = produtos.find((item) => item.id === atual.produtoId);

      return {
        ...atual,
        modalidade: primeira,
        precoPraticado: produtoAtual ? precoProduto(produtoAtual, primeira) : 0,
      };
    });
  }, [varejoAtivo, atacadoAtivo]);

  useEffect(() => {
    if (!carregado) return;

    setProduto((atual) =>
      atual.id || atual.nome ? atual : novoProduto("variacao-inicial"),
    );
  }, [carregado]);

  useEffect(() => {
    document.title = config.empresa.nome || "PDV";
  }, [config.empresa.nome]);

  const estiloTema = useMemo(() => {
    const estilo: Record<string, string> = {};

    Object.entries(config.aparencia.cores).forEach(([token, valor]) => {
      estilo[`--color-${token}`] = valor;
    });

    if (config.aparencia.cantos === "reto") {
      estilo["--radius-lg"] = "0.125rem";
      estilo["--radius-xl"] = "0.25rem";
      estilo["--radius-2xl"] = "0.375rem";
      estilo["--radius-3xl"] = "0.5rem";
    }

    if (config.aparencia.cantos === "arredondado") {
      estilo["--radius-lg"] = "0.75rem";
      estilo["--radius-xl"] = "1.125rem";
      estilo["--radius-2xl"] = "1.5rem";
      estilo["--radius-3xl"] = "2.25rem";
    }

    if (config.aparencia.corTextoCampos) {
      estilo["--cor-campo"] = config.aparencia.corTextoCampos;
    }

    if (config.aparencia.corFundo) {
      estilo.backgroundColor = config.aparencia.corFundo;
    }

    return estilo as unknown as React.CSSProperties;
  }, [config.aparencia]);

  const custoUnitario = useMemo(
    () => calcularCustoUnitario(produto),
    [produto],
  );

  const analiseVarejo = useMemo(
    () => calcularPrecificacao(produto, "varejo"),
    [produto],
  );

  const analiseAtacado = useMemo(
    () => calcularPrecificacao(produto, "atacado"),
    [produto],
  );

  const analiseSelecionada =
    modalidadeAnalise === "varejo" ? analiseVarejo : analiseAtacado;

  const categoriaDoProduto = categorias.find(
    (item) => item.id === produto.categoriaId,
  );

  const fornecedorDoProduto = fornecedores.find(
    (item) => item.id === produto.fornecedorId,
  );

  const ativo = (chave: string) => Boolean(produto.camposAtivos[chave]);

  function nomeFornecedor(id: string) {
    return (
      fornecedores.find((item) => item.id === id)?.nome ?? "Sem fornecedor"
    );
  }

  function imagemFornecedor(id: string) {
    return fornecedores.find((item) => item.id === id)?.imagem ?? "";
  }

  function codigoFornecedor(id: string) {
    return fornecedores.find((item) => item.id === id)?.codigo ?? "";
  }

  function nomeCategoria(id: string) {
    return categorias.find((item) => item.id === id)?.nome ?? "Sem categoria";
  }

  function imagemCategoria(id: string) {
    return categorias.find((item) => item.id === id)?.imagem ?? "";
  }

  function nomeSubcategoria(categoriaId: string, subId: string) {
    const categoria = categorias.find((item) => item.id === categoriaId);
    const sub = categoria?.subcategorias.find((item) => item.id === subId);

    return sub ? `${categoria?.nome} › ${sub.nome}` : "Sem subcategoria";
  }

  function imagemSubcategoria(categoriaId: string, subId: string) {
    return (
      categorias
        .find((item) => item.id === categoriaId)
        ?.subcategorias.find((item) => item.id === subId)?.imagem ?? ""
    );
  }

  function imagemDoProduto(item: Produto) {
    if (item.imagem) return item.imagem;

    const imagemSub = item.subcategoriaId
      ? imagemSubcategoria(item.categoriaId, item.subcategoriaId)
      : "";

    return imagemSub || imagemCategoria(item.categoriaId);
  }

  const subtotalCarrinho = useMemo(
    () =>
      carrinho.reduce(
        (soma, item) => soma + item.quantidade * item.precoPraticado,
        0,
      ),
    [carrinho],
  );

  const descontoAplicado = Math.min(
    desconto,
    subtotalCarrinho * (config.comercial.descontoMaximo / 100),
  );
  const totalCarrinho = subtotalCarrinho - descontoAplicado;

  const indicadores = useMemo(() => {
    let faturamento = 0;
    let faturamentoMes = 0;
    let custoTotal = 0;
    let custosEmbutidosTotal = 0;
    let lucroBrutoTotal = 0;
    let lucroLiquidoTotal = 0;

    const porCategoria = new Map<string, number>();
    const porSub = new Map<
      string,
      { categoriaId: string; subId: string; valor: number }
    >();
    const porVariacao = new Map<
      string,
      {
        produtoId: string;
        nome: string;
        rotulo: string;
        sku: string;
        quantidade: number;
        faturamento: number;
        lucro: number;
      }
    >();

    const porAtributo = new Map<string, Map<string, number>>();
    const porFornecedor = new Map<string, number>();

    vendas.forEach((venda) => {
      const totalVenda = venda.quantidade * venda.precoPraticado;
      const custoVenda = venda.quantidade * venda.custoUnitario;
      const embutidos = totalVenda * (venda.percEmbutidos / 100);
      const lucroBruto = totalVenda - custoVenda;
      const lucroLiquido = totalVenda - custoVenda - embutidos;

      const chaveFornecedor = venda.fornecedorId ?? "";
      porFornecedor.set(
        chaveFornecedor,
        (porFornecedor.get(chaveFornecedor) ?? 0) + totalVenda,
      );

      Object.entries(venda.valores ?? {}).forEach(
        ([atributoId, valorAtributo]) => {
          const mapa = porAtributo.get(atributoId) ?? new Map<string, number>();
          mapa.set(valorAtributo, (mapa.get(valorAtributo) ?? 0) + totalVenda);
          porAtributo.set(atributoId, mapa);
        },
      );

      faturamento += totalVenda;

      if (mesAtual && venda.data.startsWith(mesAtual)) {
        faturamentoMes += totalVenda;
      }
      custoTotal += custoVenda;
      custosEmbutidosTotal += embutidos;
      lucroBrutoTotal += lucroBruto;
      lucroLiquidoTotal += lucroLiquido;

      porCategoria.set(
        venda.categoriaId,
        (porCategoria.get(venda.categoriaId) ?? 0) + totalVenda,
      );

      const chaveSub = `${venda.categoriaId}|${venda.subcategoriaId}`;
      const atualSub = porSub.get(chaveSub);

      porSub.set(chaveSub, {
        categoriaId: venda.categoriaId,
        subId: venda.subcategoriaId,
        valor: (atualSub?.valor ?? 0) + totalVenda,
      });

      const atualVar = porVariacao.get(venda.varianteId);

      porVariacao.set(venda.varianteId, {
        produtoId: venda.produtoId,
        nome: venda.nomeProduto,
        rotulo: venda.rotuloVariacao,
        sku: venda.sku,
        quantidade: (atualVar?.quantidade ?? 0) + venda.quantidade,
        faturamento: (atualVar?.faturamento ?? 0) + totalVenda,
        lucro: (atualVar?.lucro ?? 0) + lucroLiquido,
      });
    });

    const margemBruta =
      faturamento > 0 ? (lucroBrutoTotal / faturamento) * 100 : 0;

    const margemLiquida =
      faturamento > 0 ? (lucroLiquidoTotal / faturamento) * 100 : 0;

    const listaCategorias: ItemBarra[] = Array.from(porCategoria.entries())
      .map(([id, valor]) => ({
        chave: id || "sem-categoria",
        rotulo: id ? nomeCategoria(id) : "Sem categoria",
        imagem: id ? imagemCategoria(id) : "",
        valor,
      }))
      .sort((a, b) => b.valor - a.valor);

    const listaSubcategorias: ItemBarra[] = Array.from(porSub.entries())
      .map(([chave, dados]) => ({
        chave,
        rotulo: dados.subId
          ? nomeSubcategoria(dados.categoriaId, dados.subId)
          : "Sem subcategoria",
        imagem: dados.subId
          ? imagemSubcategoria(dados.categoriaId, dados.subId)
          : "",
        valor: dados.valor,
      }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 8);

    const melhoresVariacoes = Array.from(porVariacao.entries())
      .map(([id, dados]) => ({
        id,
        ...dados,
        imagem: (() => {
          const encontrado = produtos.find(
            (item) => item.id === dados.produtoId,
          );
          return encontrado ? imagemDoProduto(encontrado) : "";
        })(),
      }))
      .sort((a, b) => b.faturamento - a.faturamento)
      .slice(0, 8);

    const listaAtributos = Array.from(porAtributo.entries()).map(
      ([atributoId, mapa]) => ({
        id: atributoId,
        nome:
          todosAtributos.find((a) => a.id === atributoId)?.nome ?? "Atributo",
        itens: Array.from(mapa.entries())
          .map(([valorAtributo, total]) => ({
            chave: `${atributoId}-${valorAtributo}`,
            rotulo: valorAtributo,
            imagem: "",
            valor: total,
          }))
          .sort((a, b) => b.valor - a.valor),
      }),
    );

    const listaFornecedoresVenda: ItemBarra[] = Array.from(
      porFornecedor.entries(),
    )
      .map(([id, valor]) => ({
        chave: id || "sem-fornecedor",
        rotulo: id ? nomeFornecedor(id) : "Sem fornecedor",
        imagem: id ? imagemFornecedor(id) : "",
        valor,
      }))
      .sort((a, b) => b.valor - a.valor);

    const comprasPorFornecedor = new Map<string, number>();

    produtos.forEach((item) => {
      const chave = item.fornecedorId ?? "";
      comprasPorFornecedor.set(
        chave,
        (comprasPorFornecedor.get(chave) ?? 0) +
          item.valorTotalCompra +
          item.freteTotal +
          item.embalagemTotal,
      );
    });

    const listaFornecedoresCompra: ItemBarra[] = Array.from(
      comprasPorFornecedor.entries(),
    )
      .filter(([, valor]) => valor > 0)
      .map(([id, valor]) => ({
        chave: id || "sem-fornecedor",
        rotulo: id ? nomeFornecedor(id) : "Sem fornecedor",
        imagem: id ? imagemFornecedor(id) : "",
        valor,
      }))
      .sort((a, b) => b.valor - a.valor);

    const estoquePorAtributo = new Map<string, Map<string, number>>();

    let valorEstoque = 0;
    let unidadesEstoque = 0;
    const estoqueBaixo: {
      id: string;
      nome: string;
      rotulo: string;
      sku: string;
      estoque: number;
      imagem: string;
    }[] = [];

    produtos.forEach((item) => {
      const custo = calcularCustoUnitario(item);

      item.variacoes.forEach((variacao) => {
        valorEstoque += custo * variacao.estoque;
        unidadesEstoque += variacao.estoque;

        todosAtributos.forEach((atributo) => {
          const valorAtributo = (variacao.valores[atributo.id] ?? "").trim();

          if (item.camposAtivos[atributo.id] && valorAtributo) {
            const mapa =
              estoquePorAtributo.get(atributo.id) ?? new Map<string, number>();
            mapa.set(
              valorAtributo,
              (mapa.get(valorAtributo) ?? 0) + variacao.estoque,
            );
            estoquePorAtributo.set(atributo.id, mapa);
          }
        });

        if (variacao.estoque <= config.comercial.estoqueBaixo) {
          estoqueBaixo.push({
            id: variacao.id,
            nome: item.nome,
            rotulo: rotuloVariacao(item, variacao, todosAtributos),
            sku: variacao.sku,
            estoque: variacao.estoque,
            imagem: imagemDoProduto(item),
          });
        }
      });
    });

    estoqueBaixo.sort((a, b) => a.estoque - b.estoque);

    const listaEstoqueAtributos = Array.from(estoquePorAtributo.entries()).map(
      ([atributoId, mapa]) => ({
        id: atributoId,
        nome:
          todosAtributos.find((a) => a.id === atributoId)?.nome ?? "Atributo",
        itens: Array.from(mapa.entries()).sort((a, b) => b[1] - a[1]),
      }),
    );

    return {
      faturamento,
      faturamentoMes,
      custoTotal,
      custosEmbutidosTotal,
      lucroBrutoTotal,
      lucroLiquidoTotal,
      margemBruta,
      margemLiquida,
      listaCategorias,
      listaSubcategorias,
      listaAtributos,
      listaFornecedoresVenda,
      listaFornecedoresCompra,
      listaEstoqueAtributos,
      melhoresVariacoes,
      valorEstoque,
      unidadesEstoque,
      estoqueBaixo: estoqueBaixo.slice(0, 8),
      totalVendas: cupons.length,
    };
  }, [
    vendas,
    produtos,
    categorias,
    cupons,
    todosAtributos,
    fornecedores,
    config.comercial.estoqueBaixo,
    mesAtual,
  ]);

  const produtosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return produtos.filter((item) => {
      if (filtroCategoria && item.categoriaId !== filtroCategoria) return false;
      if (filtroSub && item.subcategoriaId !== filtroSub) return false;

      if (!termo) return true;

      return (
        item.nome.toLowerCase().includes(termo) ||
        item.variacoes.some(
          (variacao) =>
            variacao.sku.toLowerCase().includes(termo) ||
            rotuloVariacao(item, variacao, todosAtributos)
              .toLowerCase()
              .includes(termo),
        )
      );
    });
  }, [produtos, busca, filtroCategoria, filtroSub, todosAtributos]);

  const categoriaFiltro = categorias.find(
    (item) => item.id === filtroCategoria,
  );
  const produtoPdv = produtos.find((item) => item.id === itemPdv.produtoId);
  const variacaoPdv = produtoPdv?.variacoes.find(
    (item) => item.id === itemPdv.varianteId,
  );

  function alternarCampo(chave: string, marcado: boolean) {
    setProduto((atual) => {
      const proximo: Produto = {
        ...atual,
        camposAtivos: { ...atual.camposAtivos, [chave]: marcado },
      };

      if (!marcado) {
        if (chave === "categoria") {
          proximo.categoriaId = "";
          proximo.subcategoriaId = "";
        }

        if (chave === "subcategoria") proximo.subcategoriaId = "";
        if (chave === "fornecedor") proximo.fornecedorId = "";
        if (chave === "imagem") proximo.imagem = "";

        if (chave === "sku") {
          proximo.variacoes = atual.variacoes.map((item) => ({
            ...item,
            sku: "",
          }));
        }

        if (todosAtributos.some((atributo) => atributo.id === chave)) {
          proximo.variacoes = atual.variacoes.map((item) => {
            const valores = { ...item.valores };
            delete valores[chave];
            return { ...item, valores };
          });
        }
      }

      return proximo;
    });
  }

  function atualizarVariacao(id: string, alteracao: Partial<Variacao>) {
    setProduto((atual) => ({
      ...atual,
      variacoes: atual.variacoes.map((item) =>
        item.id === id ? { ...item, ...alteracao } : item,
      ),
    }));
  }

  function atualizarValorVariacao(
    id: string,
    atributoId: string,
    valor: string,
  ) {
    setProduto((atual) => ({
      ...atual,
      variacoes: atual.variacoes.map((item) =>
        item.id === id
          ? { ...item, valores: { ...item.valores, [atributoId]: valor } }
          : item,
      ),
    }));
  }

  function alterarQuantidadeVariacao(id: string, nova: number) {
    setProduto((atual) => ({
      ...atual,
      variacoes: atual.variacoes.map((item) =>
        item.id === id
          ? {
              ...item,
              quantidade: nova,
              estoque: Math.max(0, item.estoque + (nova - item.quantidade)),
            }
          : item,
      ),
    }));
  }

  function adicionarVariacao() {
    setProduto((atual) => ({
      ...atual,
      variacoes: [...atual.variacoes, criarVariacao(gerarId())],
    }));
  }

  function removerVariacao(id: string) {
    setProduto((atual) => ({
      ...atual,
      variacoes:
        atual.variacoes.length > 1
          ? atual.variacoes.filter((item) => item.id !== id)
          : atual.variacoes,
    }));
  }

  function novoProduto(idVariacao: string): Produto {
    return {
      ...criarProdutoVazio(idVariacao),
      taxaCartao: config.comercial.taxaCartao,
      impostos: config.comercial.impostos,
      custoFixoRateado: config.comercial.custoFixoRateado,
      margemVarejo: config.comercial.margemVarejo,
      margemAtacado: config.comercial.margemAtacado,
    };
  }

  function salvarProduto() {
    setErroProduto("");

    if (!produto.nome.trim()) {
      setErroProduto("Informe o nome do produto.");
      return;
    }

    if (quantidadeTotal(produto) <= 0) {
      setErroProduto("A quantidade comprada precisa ser maior que zero.");
      return;
    }

    const atributoSemValor = todosAtributos.find(
      (atributo) =>
        ativo(atributo.id) &&
        produto.variacoes.some(
          (variacao) => !(variacao.valores[atributo.id] ?? "").trim(),
        ),
    );

    if (atributoSemValor) {
      setErroProduto(
        `Selecione ${atributoSemValor.nome.toLowerCase()} em todas as variações.`,
      );
      return;
    }

    const rotulos = produto.variacoes.map((item) =>
      rotuloVariacao(produto, item, todosAtributos).toLowerCase(),
    );

    if (new Set(rotulos).size !== rotulos.length) {
      setErroProduto(
        "Existem variações repetidas. Diferencie cor, tamanho, sabor ou outro atributo.",
      );
      return;
    }

    if (ativo("sku")) {
      const outros = new Set(
        produtos
          .filter((item) => item.id !== produto.id)
          .flatMap((item) =>
            item.variacoes.map((v) => v.sku.trim().toLowerCase()),
          )
          .filter(Boolean),
      );

      const atuais = produto.variacoes
        .map((item) => item.sku.trim().toLowerCase())
        .filter(Boolean);

      if (
        new Set(atuais).size !== atuais.length ||
        atuais.some((sku) => outros.has(sku))
      ) {
        setErroProduto(
          "Existe SKU duplicado. Cada variação precisa de um SKU único.",
        );
        return;
      }
    }

    if (produto.id) {
      setProdutos((atual) =>
        atual.map((item) => (item.id === produto.id ? produto : item)),
      );
    } else {
      setProdutos((atual) => [
        { ...produto, id: gerarId(), criadoEm: new Date().toISOString() },
        ...atual,
      ]);
    }

    setProduto(novoProduto(gerarId()));
  }

  function editarProduto(item: Produto) {
    setErroProduto("");
    setProduto(item);
    setAba("produtos");
  }

  function excluirProduto(id: string) {
    setProdutos((atual) => atual.filter((item) => item.id !== id));
    setCarrinho((atual) => atual.filter((item) => item.produtoId !== id));
  }

  function aplicarPrecoSugerido() {
    if (modalidadeAnalise === "varejo") {
      setProduto({
        ...produto,
        precoVendaVarejo: Number(analiseVarejo.precoSugerido.toFixed(2)),
      });
    } else {
      setProduto({
        ...produto,
        precoVendaAtacado: Number(analiseAtacado.precoSugerido.toFixed(2)),
      });
    }
  }

  function adicionarCategoria() {
    if (!novaCategoria.nome.trim()) return;

    setCategorias((atual) => [
      ...atual,
      {
        id: gerarId(),
        nome: novaCategoria.nome.trim(),
        imagem: novaCategoria.imagem,
        subcategorias: [],
      },
    ]);

    setNovaCategoria({ nome: "", imagem: "" });
  }

  function alterarImagemCategoria(id: string, imagem: string) {
    setCategorias((atual) =>
      atual.map((item) => (item.id === id ? { ...item, imagem } : item)),
    );
  }

  function excluirCategoria(id: string) {
    setCategorias((atual) => atual.filter((item) => item.id !== id));
  }

  function adicionarSubcategoria(categoriaId: string) {
    const rascunho = rascunhoSub[categoriaId];

    if (!rascunho || !rascunho.nome.trim()) return;

    setCategorias((atual) =>
      atual.map((item) =>
        item.id === categoriaId
          ? {
              ...item,
              subcategorias: [
                ...item.subcategorias,
                {
                  id: gerarId(),
                  nome: rascunho.nome.trim(),
                  imagem: rascunho.imagem,
                },
              ],
            }
          : item,
      ),
    );

    setRascunhoSub((atual) => ({
      ...atual,
      [categoriaId]: { nome: "", imagem: "" },
    }));
  }

  function alterarImagemSubcategoria(
    categoriaId: string,
    subId: string,
    imagem: string,
  ) {
    setCategorias((atual) =>
      atual.map((item) =>
        item.id === categoriaId
          ? {
              ...item,
              subcategorias: item.subcategorias.map((sub) =>
                sub.id === subId ? { ...sub, imagem } : sub,
              ),
            }
          : item,
      ),
    );
  }

  function excluirSubcategoria(categoriaId: string, subId: string) {
    setCategorias((atual) =>
      atual.map((item) =>
        item.id === categoriaId
          ? {
              ...item,
              subcategorias: item.subcategorias.filter(
                (sub) => sub.id !== subId,
              ),
            }
          : item,
      ),
    );
  }

  function adicionarAtributo() {
    const nome = novoAtributo.trim();

    if (!nome) return;

    const repetido = todosAtributos.some(
      (item) => item.nome.toLowerCase() === nome.toLowerCase(),
    );

    if (repetido) return;

    setAtributos((atual) => [
      ...atual,
      { id: `attr-${gerarId()}`, nome, opcoes: [] },
    ]);
    setNovoAtributo("");
  }

  function excluirAtributo(id: string) {
    if (atributosBase.some((item) => item.id === id)) return;

    setAtributos((atual) => atual.filter((item) => item.id !== id));
  }

  function adicionarOpcao(atributoId: string) {
    const novas = (novaOpcao[atributoId] ?? "")
      .split(/[,;]/)
      .map((item) => item.trim())
      .filter(Boolean);

    if (novas.length === 0) return;

    setAtributos((atual) =>
      atual.map((item) => {
        if (item.id !== atributoId) return item;

        const existentes = new Set(
          item.opcoes.map((opcao) => opcao.toLowerCase()),
        );
        const unicas: string[] = [];

        novas.forEach((opcao) => {
          const chave = opcao.toLowerCase();

          if (!existentes.has(chave)) {
            existentes.add(chave);
            unicas.push(opcao);
          }
        });

        return { ...item, opcoes: [...item.opcoes, ...unicas] };
      }),
    );

    setNovaOpcao((atual) => ({ ...atual, [atributoId]: "" }));
  }

  function excluirOpcao(atributoId: string, opcao: string) {
    setAtributos((atual) =>
      atual.map((item) =>
        item.id === atributoId
          ? { ...item, opcoes: item.opcoes.filter((valor) => valor !== opcao) }
          : item,
      ),
    );
  }

  function salvarFornecedor() {
    setErroFornecedor("");

    const nome = fornecedorForm.nome.trim();

    if (!nome) {
      setErroFornecedor("Informe o nome do fornecedor.");
      return;
    }

    const documentoDigitos = fornecedorForm.documento.replace(/\D/g, "");

    if (
      documentoDigitos &&
      documentoDigitos.length !== 11 &&
      documentoDigitos.length !== 14
    ) {
      setErroFornecedor("CPF deve ter 11 dígitos e CNPJ deve ter 14 dígitos.");
      return;
    }

    const outros = fornecedores.filter((item) => item.id !== fornecedorForm.id);

    if (
      documentoDigitos &&
      outros.some(
        (item) =>
          (item.documento ?? "").replace(/\D/g, "") === documentoDigitos,
      )
    ) {
      setErroFornecedor("Já existe um fornecedor com este CNPJ/CPF.");
      return;
    }

    const usados = new Set(
      outros.map((item) => item.codigo.trim().toLowerCase()),
    );

    let codigo = fornecedorForm.codigo.trim().toUpperCase();

    if (codigo) {
      if (usados.has(codigo.toLowerCase())) {
        setErroFornecedor("Já existe um fornecedor com este SKU.");
        return;
      }
    } else {
      let numero = fornecedores.length + 1;

      do {
        codigo = `FOR-${String(numero).padStart(3, "0")}`;
        numero += 1;
      } while (usados.has(codigo.toLowerCase()));
    }

    const registro: Fornecedor = {
      ...fornecedorForm,
      nome,
      codigo,
      email: fornecedorForm.email.trim(),
      uf: fornecedorForm.uf.trim().toUpperCase(),
    };

    if (fornecedorForm.id) {
      setFornecedores((atual) =>
        atual.map((item) => (item.id === registro.id ? registro : item)),
      );
    } else {
      setFornecedores((atual) => [{ ...registro, id: gerarId() }, ...atual]);
    }

    setFornecedorForm(criarFornecedorVazio());
  }

  function editarFornecedor(item: Fornecedor) {
    setErroFornecedor("");
    setFornecedorForm({ ...criarFornecedorVazio(), ...item });
  }

  function excluirFornecedor(id: string) {
    setFornecedores((atual) => atual.filter((item) => item.id !== id));
    setProdutos((atual) =>
      atual.map((item) =>
        item.fornecedorId === id ? { ...item, fornecedorId: "" } : item,
      ),
    );

    if (fornecedorForm.id === id) setFornecedorForm(criarFornecedorVazio());
  }

  function atualizarConfig<K extends keyof Configuracoes>(
    secao: K,
    alteracao: Partial<Configuracoes[K]>,
  ) {
    setConfig((atual) => ({
      ...atual,
      [secao]: { ...atual[secao], ...alteracao },
    }));
  }

  function campoEmpresa(
    chave: keyof Configuracoes["empresa"],
    rotulo: string,
    opcoes: {
      placeholder?: string;
      formatar?: (valor: string) => string;
      inputMode?: "text" | "tel" | "numeric" | "email" | "url";
      maxLength?: number;
      maiusculo?: boolean;
    } = {},
  ) {
    return (
      <Campo rotulo={rotulo}>
        <input
          value={config.empresa[chave]}
          inputMode={opcoes.inputMode}
          maxLength={opcoes.maxLength}
          placeholder={opcoes.placeholder}
          onChange={(evento) => {
            let valor = evento.target.value;

            if (opcoes.formatar) valor = opcoes.formatar(valor);
            if (opcoes.maiusculo) valor = valor.toUpperCase();

            atualizarConfig("empresa", { [chave]: valor });
          }}
          className={classeInput}
        />
      </Campo>
    );
  }

  function alternarModalidadeVenda(tipo: Modalidade, marcada: boolean) {
    setConfig((atual) => {
      const comercial = {
        ...atual.comercial,
        [tipo === "varejo" ? "vendaVarejo" : "vendaAtacado"]: marcada,
      };

      if (!comercial.vendaVarejo && !comercial.vendaAtacado) return atual;

      return { ...atual, comercial };
    });
  }

  function alternarFormaPagamento(forma: FormaPagamento, marcada: boolean) {
    setConfig((atual) => {
      const formasAtivas = {
        ...atual.comercial.formasAtivas,
        [forma]: marcada,
      };
      const ativas = formasPagamento.filter(
        (item) => formasAtivas[item] !== false,
      );

      if (ativas.length === 0) return atual;

      const padrao = ativas.includes(atual.comercial.formaPagamentoPadrao)
        ? atual.comercial.formaPagamentoPadrao
        : ativas[0];

      return {
        ...atual,
        comercial: {
          ...atual.comercial,
          formasAtivas,
          formaPagamentoPadrao: padrao,
        },
      };
    });
  }

  function corAtual(token: string) {
    const [familiaId, tom] = token.split("-");

    return (
      config.aparencia.cores[token] ??
      familiasCor.find((item) => item.id === familiaId)?.cores[Number(tom)] ??
      "#000000"
    );
  }

  function definirCor(token: string, valor: string) {
    setConfig((atual) => ({
      ...atual,
      aparencia: {
        ...atual.aparencia,
        cores: { ...atual.aparencia.cores, [token]: valor },
      },
    }));
  }

  function restaurarCor(token: string) {
    setConfig((atual) => {
      const cores = { ...atual.aparencia.cores };
      delete cores[token];

      return { ...atual, aparencia: { ...atual.aparencia, cores } };
    });
  }

  function aplicarEscala(familiaId: string, hexBase: string) {
    const familia = familiasCor.find((item) => item.id === familiaId);

    if (!familia) return;

    const escala = gerarEscala(familia.id, familia.tons, hexBase);

    setConfig((atual) => ({
      ...atual,
      aparencia: {
        ...atual.aparencia,
        cores: { ...atual.aparencia.cores, ...escala },
      },
    }));
  }

  function restaurarFamilia(familiaId: string) {
    setConfig((atual) => {
      const cores = { ...atual.aparencia.cores };

      Object.keys(cores).forEach((token) => {
        if (token.startsWith(`${familiaId}-`)) delete cores[token];
      });

      return { ...atual, aparencia: { ...atual.aparencia, cores } };
    });
  }

  function aplicarPreset(preset: { primaria: string; secundaria: string }) {
    setConfig((atual) => {
      const cores = { ...atual.aparencia.cores };

      Object.keys(cores).forEach((token) => {
        if (token.startsWith("purple-") || token.startsWith("fuchsia-")) {
          delete cores[token];
        }
      });

      if (preset.primaria) {
        Object.assign(
          cores,
          gerarEscala("purple", familiasCor[0].tons, preset.primaria),
          gerarEscala("fuchsia", familiasCor[1].tons, preset.secundaria),
        );
      }

      return { ...atual, aparencia: { ...atual.aparencia, cores } };
    });
  }

  function exportarBackup() {
    const dados = {
      versao: 6,
      exportadoEm: new Date().toISOString(),
      produtos,
      vendas,
      cupons,
      categorias,
      atributos,
      fornecedores,
      config,
    };

    const blob = new Blob([JSON.stringify(dados)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `backup-${(config.empresa.nome || "pdv")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}-${hojeLocal()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setMensagemDados("Backup exportado.");
  }

  function importarBackup(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";

    if (!arquivo) return;

    const leitor = new FileReader();

    leitor.onload = () => {
      try {
        const dados = JSON.parse(String(leitor.result));

        if (
          !Array.isArray(dados.produtos) ||
          !Array.isArray(dados.vendas) ||
          !Array.isArray(dados.cupons)
        ) {
          throw new Error("Formato inválido");
        }

        if (
          !window.confirm(
            "Importar este backup vai substituir todos os dados atuais. Continuar?",
          )
        ) {
          return;
        }

        setProdutos(dados.produtos);
        setVendas(dados.vendas);
        setCupons(dados.cupons);

        if (Array.isArray(dados.categorias)) setCategorias(dados.categorias);
        if (Array.isArray(dados.atributos)) setAtributos(dados.atributos);
        if (Array.isArray(dados.fornecedores))
          setFornecedores(dados.fornecedores);
        if (dados.config) setConfig(mesclarConfiguracoes(dados.config));

        setMensagemDados("Backup importado com sucesso.");
      } catch {
        setMensagemDados(
          "Arquivo inválido. Use um backup exportado por este sistema.",
        );
      }
    };

    leitor.readAsText(arquivo);
  }

  function apagarDados() {
    if (
      !window.confirm(
        "Apagar produtos, vendas, cupons e fornecedores? Esta ação não pode ser desfeita. Exporte um backup antes.",
      )
    ) {
      return;
    }

    setProdutos([]);
    setVendas([]);
    setCupons([]);
    setFornecedores([]);
    setCarrinho([]);
    setProduto(novoProduto(gerarId()));
    setMensagemDados("Dados apagados.");
  }

  function campoFornecedor(
    chave: keyof Fornecedor,
    rotulo: string,
    opcoes: {
      placeholder?: string;
      formatar?: (valor: string) => string;
      inputMode?: "text" | "tel" | "numeric" | "email";
      maxLength?: number;
      maiusculo?: boolean;
    } = {},
  ) {
    return (
      <Campo rotulo={rotulo}>
        <input
          value={fornecedorForm[chave]}
          inputMode={opcoes.inputMode}
          maxLength={opcoes.maxLength}
          placeholder={opcoes.placeholder}
          onChange={(evento) => {
            let valor = evento.target.value;

            if (opcoes.formatar) valor = opcoes.formatar(valor);
            if (opcoes.maiusculo) valor = valor.toUpperCase();

            setFornecedorForm({ ...fornecedorForm, [chave]: valor });
          }}
          className={classeInput}
        />
      </Campo>
    );
  }

  useEffect(() => {
    if (localStorage.getItem("beleza-modo-caixa-v1") === "1") {
      setModoCaixa(true);
      setAba("pdv");
    }
  }, []);

  async function pedirTelaCheia() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // navegador sem suporte a tela cheia
    }
  }

  function entrarModoCaixa() {
    localStorage.setItem("beleza-modo-caixa-v1", "1");
    setModoCaixa(true);
    setAba("pdv");
    pedirTelaCheia();
  }

  function abrirSaidaModoCaixa() {
    setSenhaSaida("");
    setErroSaida("");
    setConfirmandoSaida(true);
  }

  async function confirmarSaidaModoCaixa(
    evento: React.FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    if (verificandoSenha) return;

    setVerificandoSenha(true);

    const correta = await confirmarSenhaSessao(senhaSaida);

    setVerificandoSenha(false);

    if (!correta) {
      setErroSaida("Senha incorreta.");
      setSenhaSaida("");
      return;
    }

    localStorage.removeItem("beleza-modo-caixa-v1");
    setModoCaixa(false);
    setConfirmandoSaida(false);
    setSenhaSaida("");

    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignora
      }
    }
  }

  function selecionarProdutoPdv(item: Produto) {
    const variacaoInicial =
      item.variacoes.find((variacao) => variacao.estoque > 0) ??
      item.variacoes[0];

    setErroPdv("");
    setItemPdv({
      produtoId: item.id,
      varianteId: variacaoInicial?.id ?? "",
      modalidade: itemPdv.modalidade,
      quantidade: 1,
      precoPraticado: precoProduto(item, itemPdv.modalidade),
    });
  }

  function adicionarAoCarrinho() {
    setErroPdv("");

    if (!produtoPdv || !variacaoPdv) {
      setErroPdv("Selecione um produto e a variação.");
      return;
    }

    if (itemPdv.quantidade <= 0) {
      setErroPdv("Informe uma quantidade válida.");
      return;
    }

    const jaNoCarrinho = carrinho
      .filter((item) => item.varianteId === itemPdv.varianteId)
      .reduce((soma, item) => soma + item.quantidade, 0);

    if (jaNoCarrinho + itemPdv.quantidade > variacaoPdv.estoque) {
      setErroPdv(
        `Estoque insuficiente. Disponível: ${variacaoPdv.estoque} un.`,
      );
      return;
    }

    setCarrinho((atual) => [...atual, itemPdv]);

    setItemPdv({
      produtoId: "",
      varianteId: "",
      modalidade: itemPdv.modalidade,
      quantidade: 1,
      precoPraticado: 0,
    });
  }

  function removerDoCarrinho(indice: number) {
    setCarrinho((atual) => atual.filter((_, posicao) => posicao !== indice));
  }

  function finalizarVenda() {
    setErroPdv("");

    if (carrinho.length === 0) {
      setErroPdv("Adicione ao menos um item ao carrinho.");
      return;
    }

    if (config.comercial.exigirCliente && !cliente.trim()) {
      setErroPdv("Informe o nome do cliente para finalizar a venda.");
      return;
    }

    const dataIso = new Date().toISOString();
    const dataLocal = hojeLocal();
    const cupomId = gerarId();
    const numero =
      cupons.reduce((maior, item) => Math.max(maior, item.numero), 0) + 1;

    const fatorDesconto =
      subtotalCarrinho > 0 ? 1 - descontoAplicado / subtotalCarrinho : 1;

    const novasVendas: Venda[] = [];
    const itensCupom: ItemCupom[] = [];

    carrinho.forEach((item) => {
      const produtoItem = produtos.find((p) => p.id === item.produtoId);
      const variacaoItem = produtoItem?.variacoes.find(
        (v) => v.id === item.varianteId,
      );

      if (!produtoItem || !variacaoItem) return;

      const rotulo = rotuloVariacao(produtoItem, variacaoItem, todosAtributos);

      const valoresVenda: Record<string, string> = {};

      todosAtributos.forEach((atributo) => {
        const valorAtributo = (variacaoItem.valores[atributo.id] ?? "").trim();

        if (produtoItem.camposAtivos[atributo.id] && valorAtributo) {
          valoresVenda[atributo.id] = valorAtributo;
        }
      });

      novasVendas.push({
        id: gerarId(),
        cupomId,
        produtoId: produtoItem.id,
        varianteId: variacaoItem.id,
        nomeProduto: produtoItem.nome,
        rotuloVariacao: rotulo,
        sku: variacaoItem.sku,
        valores: valoresVenda,
        categoriaId: produtoItem.categoriaId,
        subcategoriaId: produtoItem.subcategoriaId,
        fornecedorId: produtoItem.fornecedorId ?? "",
        modalidade: item.modalidade,
        quantidade: item.quantidade,
        precoPraticado: item.precoPraticado * fatorDesconto,
        custoUnitario: calcularCustoUnitario(produtoItem),
        percEmbutidos:
          produtoItem.taxaCartao +
          produtoItem.impostos +
          produtoItem.custoFixoRateado,
        data: dataLocal,
        formaPagamento,
      });

      itensCupom.push({
        nome:
          rotulo === "Único"
            ? produtoItem.nome
            : `${produtoItem.nome} - ${rotulo}`,
        sku: variacaoItem.sku,
        modalidade: item.modalidade,
        quantidade: item.quantidade,
        precoUnitario: item.precoPraticado,
        total: item.quantidade * item.precoPraticado,
      });
    });

    const novoCupom: Cupom = {
      id: cupomId,
      numero,
      dataHora: dataIso,
      cliente: cliente.trim(),
      formaPagamento,
      itens: itensCupom,
      subtotal: subtotalCarrinho,
      desconto: descontoAplicado,
      total: totalCarrinho,
    };

    setProdutos((atual) =>
      atual.map((produtoAtual) => ({
        ...produtoAtual,
        variacoes: produtoAtual.variacoes.map((variacao) => {
          const vendido = carrinho
            .filter((item) => item.varianteId === variacao.id)
            .reduce((soma, item) => soma + item.quantidade, 0);

          return vendido > 0
            ? { ...variacao, estoque: Math.max(0, variacao.estoque - vendido) }
            : variacao;
        }),
      })),
    );

    setVendas((atual) => [...novasVendas, ...atual]);
    setCupons((atual) => [novoCupom, ...atual]);
    setAvisoCupom(null);
    setCupomAberto(novoCupom);

    setCarrinho([]);
    setCliente("");
    setDesconto(0);
    setFormaPagamento(config.comercial.formaPagamentoPadrao);
  }

  function excluirCupom(cupomId: string) {
    setCupons((atual) => atual.filter((item) => item.id !== cupomId));
    setVendas((atual) => atual.filter((item) => item.cupomId !== cupomId));
  }

  function abrirCupom(cupom: Cupom) {
    setAvisoCupom(null);
    setCupomAberto(cupom);
  }

  function fecharCupom() {
    setAvisoCupom(null);
    setCupomAberto(null);
  }

  async function copiarImagemCupom() {
    const elemento = document.getElementById("cupom-imagem");

    if (!elemento) return;

    if (
      typeof ClipboardItem === "undefined" ||
      !navigator.clipboard ||
      typeof navigator.clipboard.write !== "function"
    ) {
      setAvisoCupom({
        texto:
          "Seu navegador não permite copiar imagens. Use HTTPS ou localhost em um navegador atualizado.",
        erro: true,
      });
      return;
    }

    setCopiandoImagem(true);
    setAvisoCupom(null);

    const palco = document.createElement("div");
    palco.style.cssText =
      "position:fixed;left:-10000px;top:0;width:320px;background:#ffffff;pointer-events:none;";

    try {
      const copia = elemento.cloneNode(true) as HTMLElement;
      copia.removeAttribute("id");
      copia.style.margin = "0";
      copia.style.width = "320px";
      palco.appendChild(copia);
      document.body.appendChild(palco);

      const largura = 320;
      const altura = Math.ceil(copia.scrollHeight);
      const escala = altura > 3000 ? 2 : 3;

      const imagemPromessa = toBlob(copia, {
        pixelRatio: escala,
        backgroundColor: "#ffffff",
        cacheBust: true,
        width: largura,
        height: altura,
      }).then((blob) => {
        if (!blob) throw new Error("Falha ao gerar a imagem");
        return blob;
      });

      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": imagemPromessa }),
      ]);

      setAvisoCupom({
        texto:
          "Imagem copiada! Abra a conversa no WhatsApp Web e cole com Ctrl+V.",
        erro: false,
      });
    } catch {
      setAvisoCupom({
        texto:
          "Não foi possível copiar a imagem. Verifique se o site está em HTTPS ou localhost e permita o acesso à área de transferência.",
        erro: true,
      });
    } finally {
      palco.remove();
      setCopiandoImagem(false);
    }
  }

  return (
    <main
      style={estiloTema}
      className={`bg-slate-100 ${
        modoCaixa
          ? "fixed inset-0 z-30 overflow-y-auto p-4"
          : "min-h-screen p-4 md:p-8"
      }`}
    >
      <div
        className={`mx-auto space-y-6 ${modoCaixa ? "max-w-none" : "max-w-6xl"}`}
      >
        {modoCaixa ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-5 py-3 shadow-sm">
            <div className="flex min-w-0 items-center gap-3">
              <Miniatura
                src={config.empresa.logo}
                nome={config.empresa.nome || "L"}
                className="h-10 w-10 rounded-xl"
              />
              <div className="min-w-0">
                <p className="truncate font-bold text-slate-900">
                  {config.empresa.nome || "Frente de caixa"}
                </p>
                <p className="text-xs text-slate-500">
                  Modo caixa • somente PDV
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={pedirTelaCheia}
                className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
              >
                Tela cheia do navegador
              </button>
              <button
                onClick={abrirSaidaModoCaixa}
                className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
              >
                Sair do modo caixa
              </button>
            </div>
          </div>
        ) : null}
        <header
          className={`${modoCaixa ? "hidden" : ""} rounded-3xl p-6 text-white shadow-lg ${
            config.aparencia.cabecalhoGradiente
              ? "bg-gradient-to-r from-fuchsia-600 to-purple-600"
              : "bg-purple-600"
          }`}
        >
          <div className="flex flex-wrap items-center gap-4">
            <Miniatura
              src={config.empresa.logo}
              nome={config.empresa.nome || "L"}
              className="h-14 w-14 rounded-2xl"
            />
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold md:text-3xl">
                {config.empresa.nome || "Minha empresa"}
              </h1>
              {config.empresa.slogan ? (
                <p className="mt-1 max-w-2xl text-sm text-fuchsia-100">
                  {config.empresa.slogan}
                </p>
              ) : null}
            </div>
          </div>
        </header>

        {erroArmazenamento ? (
          <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {erroArmazenamento}
          </p>
        ) : null}

        <nav className={`flex flex-wrap gap-2 ${modoCaixa ? "hidden" : ""}`}>
          {[
            { valor: "dashboard", label: "Dashboard" },
            { valor: "pdv", label: "PDV" },
            { valor: "produtos", label: "Produtos e precificação" },
            { valor: "categorias", label: "Categorias e atributos" },
            { valor: "fornecedores", label: "Fornecedores" },
            { valor: "configuracoes", label: "Configurações" },
          ].map((item) => (
            <button
              key={item.valor}
              onClick={() => setAba(item.valor as typeof aba)}
              className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
                aba === item.valor
                  ? "bg-purple-600 text-white"
                  : "bg-white text-slate-700 hover:bg-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {aba === "produtos" ? (
          <>
            <section className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(340px,1fr)]">
              <div className="min-w-0 space-y-6">
                <div className="rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    {produto.id ? "Editar produto" : "Cadastrar produto"}
                  </h2>

                  <div className="mt-5 grid gap-4">
                    <Campo rotulo="Nome do produto">
                      <input
                        value={produto.nome}
                        onChange={(evento) =>
                          setProduto({ ...produto, nome: evento.target.value })
                        }
                        className={classeInput}
                        placeholder="Ex.: Corrente, brilho labial, presilha de cabelo"
                      />
                    </Campo>

                    <div>
                      <p className="text-sm font-medium text-slate-700">
                        Campos utilizados neste produto
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Marque apenas o que faz sentido. Campos desmarcados
                        ficam inativos.
                      </p>

                      <div className="mt-3 grid gap-2 sm:grid-cols-3">
                        <Caixa
                          rotulo="Categoria"
                          marcado={ativo("categoria")}
                          aoAlterar={(valor) =>
                            alternarCampo("categoria", valor)
                          }
                        />
                        <Caixa
                          rotulo="Subcategoria"
                          marcado={ativo("subcategoria")}
                          aoAlterar={(valor) =>
                            alternarCampo("subcategoria", valor)
                          }
                        />
                        <Caixa
                          rotulo="Imagem"
                          marcado={ativo("imagem")}
                          aoAlterar={(valor) => alternarCampo("imagem", valor)}
                        />
                        <Caixa
                          rotulo="Código SKU"
                          marcado={ativo("sku")}
                          aoAlterar={(valor) => alternarCampo("sku", valor)}
                        />
                        <Caixa
                          rotulo="Fornecedor"
                          marcado={ativo("fornecedor")}
                          aoAlterar={(valor) =>
                            alternarCampo("fornecedor", valor)
                          }
                        />
                        {todosAtributos.map((atributo) => (
                          <Caixa
                            key={atributo.id}
                            rotulo={atributo.nome}
                            marcado={ativo(atributo.id)}
                            aoAlterar={(valor) =>
                              alternarCampo(atributo.id, valor)
                            }
                          />
                        ))}
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Campo rotulo="Categoria">
                        <select
                          value={produto.categoriaId}
                          disabled={!ativo("categoria")}
                          onChange={(evento) =>
                            setProduto({
                              ...produto,
                              categoriaId: evento.target.value,
                              subcategoriaId: "",
                            })
                          }
                          className={classeInput}
                        >
                          <option value="">Selecione</option>
                          {categorias.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.nome}
                            </option>
                          ))}
                        </select>
                      </Campo>

                      <Campo rotulo="Subcategoria">
                        <select
                          value={produto.subcategoriaId}
                          disabled={
                            !ativo("categoria") || !ativo("subcategoria")
                          }
                          onChange={(evento) =>
                            setProduto({
                              ...produto,
                              subcategoriaId: evento.target.value,
                            })
                          }
                          className={classeInput}
                        >
                          <option value="">Selecione</option>
                          {(categoriaDoProduto?.subcategorias ?? []).map(
                            (item) => (
                              <option key={item.id} value={item.id}>
                                {item.nome}
                              </option>
                            ),
                          )}
                        </select>
                      </Campo>
                    </div>

                    <Campo rotulo="Fornecedor">
                      <select
                        value={produto.fornecedorId ?? ""}
                        disabled={!ativo("fornecedor")}
                        onChange={(evento) =>
                          setProduto({
                            ...produto,
                            fornecedorId: evento.target.value,
                          })
                        }
                        className={classeInput}
                      >
                        <option value="">
                          {fornecedores.length === 0
                            ? "Cadastre na aba Fornecedores"
                            : "Selecione"}
                        </option>
                        {fornecedores.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.nome}
                            {item.codigo ? ` • ${item.codigo}` : ""}
                          </option>
                        ))}
                      </select>
                    </Campo>

                    {fornecedorDoProduto && ativo("fornecedor") ? (
                      <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                        <Miniatura
                          src={fornecedorDoProduto.imagem}
                          nome={fornecedorDoProduto.nome}
                          className="h-12 w-12"
                        />
                        <div className="min-w-0 text-xs text-slate-600">
                          <p className="truncate text-sm font-semibold text-slate-800">
                            {fornecedorDoProduto.nome}
                          </p>
                          <p>
                            SKU {fornecedorDoProduto.codigo || "—"}
                            {fornecedorDoProduto.telefone
                              ? ` • ${fornecedorDoProduto.telefone}`
                              : ""}
                          </p>
                        </div>
                      </div>
                    ) : null}

                    <div>
                      <p className="mb-2 text-sm font-medium text-slate-700">
                        Imagem do produto
                      </p>
                      <p className="-mt-1 mb-2 text-xs text-slate-500">
                        Sem imagem própria, o produto usa a da subcategoria ou
                        da categoria.
                      </p>
                      <ImagemUpload
                        valor={produto.imagem}
                        desabilitado={!ativo("imagem")}
                        aoAlterar={(imagem) =>
                          setProduto({ ...produto, imagem })
                        }
                      />
                    </div>

                    <Campo rotulo="Tipo de compra">
                      <select
                        value={produto.tipoCompra}
                        onChange={(evento) =>
                          setProduto({
                            ...produto,
                            tipoCompra: evento.target.value as TipoCompra,
                          })
                        }
                        className={classeInput}
                      >
                        <option value="unitario">Compra unitária</option>
                        <option value="atacado">
                          Compra em atacado / granel
                        </option>
                      </select>
                    </Campo>
                  </div>
                </div>

                <div className="rounded-3xl border-l-4 border-sky-500 bg-white p-6 shadow-sm">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-100 text-sm font-bold text-sky-700">
                      1
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Compra
                      </h3>
                      <p className="text-xs text-slate-500">
                        Valores do lote e as variações compradas (cor, tamanho,
                        sabor, SKU e quantidades).
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid gap-4 sm:grid-cols-3">
                    <Campo rotulo="Valor total da compra (R$)">
                      <CampoNumero
                        valor={produto.valorTotalCompra}
                        aoAlterar={(valor) =>
                          setProduto({ ...produto, valorTotalCompra: valor })
                        }
                        className={classeInput}
                      />
                    </Campo>

                    <Campo rotulo="Frete total do lote (R$)">
                      <CampoNumero
                        valor={produto.freteTotal}
                        aoAlterar={(valor) =>
                          setProduto({ ...produto, freteTotal: valor })
                        }
                        className={classeInput}
                      />
                    </Campo>

                    <Campo rotulo="Embalagem total do lote (R$)">
                      <CampoNumero
                        valor={produto.embalagemTotal}
                        aoAlterar={(valor) =>
                          setProduto({ ...produto, embalagemTotal: valor })
                        }
                        className={classeInput}
                      />
                    </Campo>
                  </div>

                  <div className="mt-5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-slate-700">
                        Variações compradas
                      </p>
                      <button
                        type="button"
                        onClick={adicionarVariacao}
                        className="rounded-lg bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-200"
                      >
                        + Adicionar variação
                      </button>
                    </div>

                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-[640px] text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500">
                            <th className="py-2 pr-2">SKU</th>
                            {todosAtributos.map((atributo) => (
                              <th key={atributo.id} className="py-2 pr-2">
                                {atributo.nome}
                              </th>
                            ))}
                            <th className="py-2 pr-2">Qtd. comprada</th>
                            <th className="py-2 pr-2">Estoque</th>
                            <th className="py-2"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {produto.variacoes.map((variacao) => (
                            <tr
                              key={variacao.id}
                              className="border-b border-slate-100"
                            >
                              <td className="py-2 pr-2">
                                <input
                                  value={variacao.sku}
                                  disabled={!ativo("sku")}
                                  onChange={(evento) =>
                                    atualizarVariacao(variacao.id, {
                                      sku: evento.target.value,
                                    })
                                  }
                                  className={`${classeInput} w-28`}
                                  placeholder="SKU"
                                />
                              </td>
                              {todosAtributos.map((atributo) => (
                                <td key={atributo.id} className="py-2 pr-2">
                                  <select
                                    value={variacao.valores[atributo.id] ?? ""}
                                    disabled={!ativo(atributo.id)}
                                    onChange={(evento) =>
                                      atualizarValorVariacao(
                                        variacao.id,
                                        atributo.id,
                                        evento.target.value,
                                      )
                                    }
                                    className={`${classeInput} w-32`}
                                  >
                                    <option value="">
                                      {atributo.opcoes.length === 0
                                        ? "Sem opções"
                                        : "Selecione"}
                                    </option>
                                    {atributo.opcoes.map((opcao) => (
                                      <option key={opcao} value={opcao}>
                                        {opcao}
                                      </option>
                                    ))}
                                    {variacao.valores[atributo.id] &&
                                    !atributo.opcoes.includes(
                                      variacao.valores[atributo.id],
                                    ) ? (
                                      <option
                                        value={variacao.valores[atributo.id]}
                                      >
                                        {variacao.valores[atributo.id]}
                                      </option>
                                    ) : null}
                                  </select>
                                </td>
                              ))}
                              <td className="py-2 pr-2">
                                <CampoNumero
                                  valor={variacao.quantidade}
                                  aoAlterar={(valor) =>
                                    alterarQuantidadeVariacao(
                                      variacao.id,
                                      valor,
                                    )
                                  }
                                  decimais={0}
                                  className={`${classeInput} w-24`}
                                />
                              </td>
                              <td className="py-2 pr-2 font-semibold text-slate-700">
                                {variacao.estoque}
                              </td>
                              <td className="py-2">
                                <button
                                  type="button"
                                  onClick={() => removerVariacao(variacao.id)}
                                  disabled={produto.variacoes.length === 1}
                                  className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  Remover
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {todosAtributos.some((atributo) => ativo(atributo.id)) ? (
                    <div className="mt-4 rounded-2xl border border-dashed border-sky-300 bg-sky-50/50 p-4">
                      <p className="text-sm font-semibold text-slate-700">
                        Opções dos atributos ativos
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Cadastre as opções separadas por vírgula, por exemplo
                        Amarelo, Azul, Vermelho. Elas aparecem na lista de cada
                        variação.
                      </p>

                      <div className="mt-3 space-y-4">
                        {todosAtributos
                          .filter((atributo) => ativo(atributo.id))
                          .map((atributo) => (
                            <div key={atributo.id}>
                              <p className="mb-1 text-xs font-semibold text-slate-600">
                                {atributo.nome}
                              </p>
                              <EditorOpcoes
                                atributo={atributo}
                                valor={novaOpcao[atributo.id] ?? ""}
                                aoAlterarValor={(valor) =>
                                  setNovaOpcao((atual) => ({
                                    ...atual,
                                    [atributo.id]: valor,
                                  }))
                                }
                                aoAdicionar={() => adicionarOpcao(atributo.id)}
                                aoExcluir={(opcao) =>
                                  excluirOpcao(atributo.id, opcao)
                                }
                              />
                            </div>
                          ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
                      <p className="text-sm font-medium text-sky-700">
                        Quantidade total comprada
                      </p>
                      <p className="mt-1 text-2xl font-bold text-sky-800">
                        {quantidadeTotal(produto)} un.
                      </p>
                      <p className="mt-1 text-xs text-sky-700">
                        Soma de todas as variações.
                      </p>
                    </div>

                    <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
                      <p className="text-sm font-medium text-sky-700">
                        Custo unitário real
                      </p>
                      <p className="mt-1 text-2xl font-bold text-sky-800">
                        {brl.format(custoUnitario)}
                      </p>
                      <p className="mt-1 text-xs text-sky-700">
                        (compra + frete + embalagem) dividido pela quantidade
                        total.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl border-l-4 border-fuchsia-500 bg-white p-6 shadow-sm">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-fuchsia-100 text-sm font-bold text-fuchsia-700">
                      2
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Venda
                      </h3>
                      <p className="text-xs text-slate-500">
                        Custos embutidos, margens e preços válidos para todas as
                        variações do produto.
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid gap-4 sm:grid-cols-3">
                    <Campo rotulo="Taxa de cartão (%)">
                      <CampoNumero
                        valor={produto.taxaCartao}
                        aoAlterar={(valor) =>
                          setProduto({ ...produto, taxaCartao: valor })
                        }
                        className={classeInput}
                      />
                    </Campo>

                    <Campo rotulo="Impostos sobre venda (%)">
                      <CampoNumero
                        valor={produto.impostos}
                        aoAlterar={(valor) =>
                          setProduto({ ...produto, impostos: valor })
                        }
                        className={classeInput}
                      />
                    </Campo>

                    <Campo rotulo="Custo fixo rateado (%)">
                      <CampoNumero
                        valor={produto.custoFixoRateado}
                        aoAlterar={(valor) =>
                          setProduto({ ...produto, custoFixoRateado: valor })
                        }
                        className={classeInput}
                      />
                    </Campo>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {varejoAtivo ? (
                      <Campo rotulo="Margem desejada no varejo (%)">
                        <CampoNumero
                          valor={produto.margemVarejo}
                          aoAlterar={(valor) =>
                            setProduto({ ...produto, margemVarejo: valor })
                          }
                          className={classeInput}
                        />
                      </Campo>
                    ) : null}

                    {atacadoAtivo ? (
                      <Campo rotulo="Margem desejada no atacado (%)">
                        <CampoNumero
                          valor={produto.margemAtacado}
                          aoAlterar={(valor) =>
                            setProduto({ ...produto, margemAtacado: valor })
                          }
                          className={classeInput}
                        />
                      </Campo>
                    ) : null}

                    {varejoAtivo ? (
                      <Campo rotulo="Preço de venda no varejo (R$)">
                        <CampoNumero
                          valor={produto.precoVendaVarejo}
                          aoAlterar={(valor) =>
                            setProduto({ ...produto, precoVendaVarejo: valor })
                          }
                          className={classeInput}
                        />
                      </Campo>
                    ) : null}

                    {atacadoAtivo ? (
                      <Campo rotulo="Preço de venda no atacado (R$)">
                        <CampoNumero
                          valor={produto.precoVendaAtacado}
                          aoAlterar={(valor) =>
                            setProduto({ ...produto, precoVendaAtacado: valor })
                          }
                          className={classeInput}
                        />
                      </Campo>
                    ) : null}
                  </div>
                </div>

                {erroProduto ? (
                  <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                    {erroProduto}
                  </p>
                ) : null}

                <div className="grid gap-3">
                  <button
                    onClick={salvarProduto}
                    className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700"
                  >
                    {produto.id ? "Salvar alterações" : "Cadastrar produto"}
                  </button>

                  {produto.id ? (
                    <button
                      onClick={() => {
                        setErroProduto("");
                        setProduto(novoProduto(gerarId()));
                      }}
                      className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      Cancelar edição
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="min-w-0">
                <div className="h-fit space-y-4 rounded-3xl bg-white p-6 shadow-sm xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto">
                  <h2 className="text-lg font-bold text-slate-900">
                    Análise de precificação
                  </h2>

                  <div className="flex flex-wrap gap-2">
                    {modalidadesAtivas.map((item) => (
                      <button
                        key={item.valor}
                        onClick={() => setModalidadeAnalise(item.valor)}
                        className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                          modalidadeAnalise === item.valor
                            ? "bg-purple-600 text-white"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <div className="rounded-2xl bg-purple-50 p-4">
                    <p className="text-sm font-medium text-purple-700">
                      Preço sugerido no {modalidadeAnalise}
                    </p>
                    <p className="mt-1 text-3xl font-bold text-purple-800">
                      {brl.format(analiseSelecionada.precoSugerido)}
                    </p>
                    <p className="mt-1 text-xs text-purple-700">
                      Considera custo unitário, taxas, impostos, custos fixos e
                      margem de {analiseSelecionada.margem}%.
                    </p>

                    <button
                      onClick={aplicarPrecoSugerido}
                      className="mt-3 rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-700"
                    >
                      Aplicar preço sugerido
                    </button>
                  </div>

                  <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
                    <Card
                      titulo="Custo unitário"
                      valor={brl.format(custoUnitario)}
                      descricao="Custo real por unidade"
                    />
                    <Card
                      titulo="Markup"
                      valor={`${analiseSelecionada.markup.toFixed(2)}x`}
                      descricao={`${analiseSelecionada.markupPercentual.toFixed(2)}% sobre o custo`}
                    />
                    <Card
                      titulo="Custos embutidos"
                      valor={brl.format(analiseSelecionada.custosEmbutidos)}
                      descricao="Taxas, impostos e custos fixos"
                    />
                    <Card
                      titulo="Lucro bruto"
                      valor={brl.format(analiseSelecionada.lucroBruto)}
                      destaque={
                        analiseSelecionada.lucroBruto >= 0
                          ? "positivo"
                          : "negativo"
                      }
                      descricao={`Margem bruta: ${analiseSelecionada.margemBruta.toFixed(2)}%`}
                    />
                    <Card
                      titulo="Lucro líquido"
                      valor={brl.format(analiseSelecionada.lucroLiquido)}
                      destaque={
                        analiseSelecionada.lucroLiquido >= 0
                          ? "positivo"
                          : "negativo"
                      }
                      descricao={`Margem líquida: ${analiseSelecionada.margemLiquida.toFixed(2)}%`}
                    />
                    <Card
                      titulo="Diferença do preço praticado"
                      valor={brl.format(analiseSelecionada.diferencaPreco)}
                      destaque={
                        analiseSelecionada.diferencaPreco >= 0
                          ? "positivo"
                          : "negativo"
                      }
                      descricao="Comparado ao preço sugerido"
                    />
                  </div>
                </div>
              </div>
            </section>

            <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Produtos cadastrados
              </h2>

              {produtos.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  Nenhum produto cadastrado ainda.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[1150px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-3">Produto</th>
                        <th className="py-3">Categoria</th>
                        <th className="py-3">Fornecedor</th>
                        <th className="py-3">Variações e estoque</th>
                        <th className="py-3">Custo unit.</th>
                        {varejoAtivo ? (
                          <>
                            <th className="py-3">Varejo</th>
                            <th className="py-3">Lucro varejo</th>
                          </>
                        ) : null}
                        {atacadoAtivo ? (
                          <>
                            <th className="py-3">Atacado</th>
                            <th className="py-3">Lucro atacado</th>
                          </>
                        ) : null}
                        <th className="py-3">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {produtos.map((item) => {
                        const varejo = calcularPrecificacao(item, "varejo");
                        const atacado = calcularPrecificacao(item, "atacado");

                        return (
                          <tr
                            key={item.id}
                            className="border-b border-slate-100 align-top text-slate-700"
                          >
                            <td className="py-3">
                              <div className="flex items-center gap-3">
                                <Miniatura
                                  src={imagemDoProduto(item)}
                                  nome={item.nome}
                                  className="h-12 w-12"
                                />
                                <span className="font-medium">{item.nome}</span>
                              </div>
                            </td>
                            <td className="py-3">
                              <p>
                                {item.categoriaId
                                  ? nomeCategoria(item.categoriaId)
                                  : "—"}
                              </p>
                              {item.subcategoriaId ? (
                                <p className="text-xs text-slate-500">
                                  {
                                    nomeSubcategoria(
                                      item.categoriaId,
                                      item.subcategoriaId,
                                    ).split(" › ")[1]
                                  }
                                </p>
                              ) : null}
                            </td>
                            <td className="py-3">
                              {item.fornecedorId ? (
                                <div className="flex items-center gap-2">
                                  <Miniatura
                                    src={imagemFornecedor(item.fornecedorId)}
                                    nome={nomeFornecedor(item.fornecedorId)}
                                    className="h-8 w-8"
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-medium text-slate-700">
                                      {nomeFornecedor(item.fornecedorId)}
                                    </p>
                                    {codigoFornecedor(item.fornecedorId) ? (
                                      <p className="text-[11px] text-slate-400">
                                        {codigoFornecedor(item.fornecedorId)}
                                      </p>
                                    ) : null}
                                  </div>
                                </div>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="py-3">
                              <div className="flex max-w-xs flex-wrap gap-1">
                                {item.variacoes.map((variacao) => (
                                  <span
                                    key={variacao.id}
                                    className={`rounded-full px-2 py-1 text-xs font-medium ${
                                      variacao.estoque <=
                                      config.comercial.estoqueBaixo
                                        ? "bg-amber-100 text-amber-800"
                                        : "bg-slate-100 text-slate-700"
                                    }`}
                                  >
                                    {rotuloVariacao(
                                      item,
                                      variacao,
                                      todosAtributos,
                                    )}
                                    {variacao.sku ? ` • ${variacao.sku}` : ""} (
                                    {variacao.estoque})
                                  </span>
                                ))}
                              </div>
                              <p className="mt-1 text-xs text-slate-500">
                                Total em estoque: {estoqueTotal(item)} un.
                              </p>
                            </td>
                            <td className="py-3">
                              {brl.format(calcularCustoUnitario(item))}
                            </td>
                            {varejoAtivo ? (
                              <>
                                <td className="py-3">
                                  {brl.format(item.precoVendaVarejo)}
                                </td>
                                <td
                                  className={`py-3 font-semibold ${
                                    varejo.lucroLiquido >= 0
                                      ? "text-emerald-600"
                                      : "text-rose-600"
                                  }`}
                                >
                                  {brl.format(varejo.lucroLiquido)}
                                </td>
                              </>
                            ) : null}
                            {atacadoAtivo ? (
                              <>
                                <td className="py-3">
                                  {brl.format(item.precoVendaAtacado)}
                                </td>
                                <td
                                  className={`py-3 font-semibold ${
                                    atacado.lucroLiquido >= 0
                                      ? "text-emerald-600"
                                      : "text-rose-600"
                                  }`}
                                >
                                  {brl.format(atacado.lucroLiquido)}
                                </td>
                              </>
                            ) : null}
                            <td className="py-3">
                              <div className="flex gap-2">
                                <button
                                  onClick={() => editarProduto(item)}
                                  className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                                >
                                  Editar
                                </button>
                                <button
                                  onClick={() => excluirProduto(item.id)}
                                  className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                                >
                                  Excluir
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : null}

        {aba === "categorias" ? (
          <section className="space-y-6">
            <div className="grid items-stretch gap-6 lg:grid-cols-2">
              <div className="rounded-3xl bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Nova categoria
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  A imagem aparece nos filtros do PDV, nos gráficos do dashboard
                  e serve de imagem padrão para produtos sem foto.
                </p>

                <div className="mt-5 grid gap-4">
                  <Campo rotulo="Nome da categoria">
                    <input
                      value={novaCategoria.nome}
                      onChange={(evento) =>
                        setNovaCategoria({
                          ...novaCategoria,
                          nome: evento.target.value,
                        })
                      }
                      className={classeInput}
                      placeholder="Ex.: Acessórios de cabelo"
                    />
                  </Campo>

                  <ImagemUpload
                    valor={novaCategoria.imagem}
                    aoAlterar={(imagem) =>
                      setNovaCategoria({ ...novaCategoria, imagem })
                    }
                  />

                  <button
                    onClick={adicionarCategoria}
                    className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700"
                  >
                    Adicionar categoria
                  </button>
                </div>
              </div>

              <div className="relative min-h-[420px] rounded-3xl bg-white shadow-sm lg:min-h-0">
                <div className="absolute inset-0 flex flex-col p-6">
                  <h2 className="text-lg font-bold text-slate-900">
                    Atributos e opções
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Crie o atributo e cadastre as opções dele. Exemplo: Cor com
                    Amarelo, Azul e Vermelho. Depois ative o atributo no produto
                    e escolha a opção em cada variação.
                  </p>

                  <ListaRolavel>
                    {atributos.map((atributo) => (
                      <div
                        key={atributo.id}
                        className="rounded-2xl border border-slate-200 p-4"
                      >
                        <div className="mb-3 flex items-center justify-between">
                          <p className="font-semibold text-slate-800">
                            {atributo.nome}
                          </p>

                          {atributosBase.some(
                            (base) => base.id === atributo.id,
                          ) ? (
                            <span className="rounded-full bg-purple-100 px-2 py-1 text-[10px] font-semibold text-purple-800">
                              Padrão
                            </span>
                          ) : (
                            <button
                              onClick={() => excluirAtributo(atributo.id)}
                              className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                            >
                              Excluir atributo
                            </button>
                          )}
                        </div>

                        <EditorOpcoes
                          atributo={atributo}
                          valor={novaOpcao[atributo.id] ?? ""}
                          aoAlterarValor={(valor) =>
                            setNovaOpcao((atual) => ({
                              ...atual,
                              [atributo.id]: valor,
                            }))
                          }
                          aoAdicionar={() => adicionarOpcao(atributo.id)}
                          aoExcluir={(opcao) =>
                            excluirOpcao(atributo.id, opcao)
                          }
                        />
                      </div>
                    ))}
                  </ListaRolavel>

                  <div className="mt-4 flex gap-2 border-t border-slate-200 pt-4">
                    <input
                      value={novoAtributo}
                      onChange={(evento) =>
                        setNovoAtributo(evento.target.value)
                      }
                      className={`${classeInput} min-w-0 flex-1`}
                      placeholder="Novo atributo. Ex.: Material"
                    />
                    <button
                      onClick={adicionarAtributo}
                      className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
                    >
                      Criar
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-2">
              {categorias.map((categoria) => {
                const rascunho = rascunhoSub[categoria.id] ?? {
                  nome: "",
                  imagem: "",
                };

                return (
                  <div
                    key={categoria.id}
                    className="rounded-3xl bg-white p-6 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <ImagemUpload
                          valor={categoria.imagem}
                          aoAlterar={(imagem) =>
                            alterarImagemCategoria(categoria.id, imagem)
                          }
                          tamanho="h-16 w-16"
                        />
                        <h3 className="text-base font-bold text-slate-900">
                          {categoria.nome}
                        </h3>
                      </div>

                      <button
                        onClick={() => excluirCategoria(categoria.id)}
                        className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                      >
                        Excluir
                      </button>
                    </div>

                    <div className="mt-5">
                      <p className="text-sm font-semibold text-slate-700">
                        Subcategorias
                      </p>

                      {categoria.subcategorias.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">
                          Nenhuma subcategoria cadastrada.
                        </p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {categoria.subcategorias.map((sub) => (
                            <div
                              key={sub.id}
                              className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-2"
                            >
                              <div className="flex items-center gap-3">
                                <ImagemUpload
                                  valor={sub.imagem}
                                  aoAlterar={(imagem) =>
                                    alterarImagemSubcategoria(
                                      categoria.id,
                                      sub.id,
                                      imagem,
                                    )
                                  }
                                  tamanho="h-12 w-12"
                                />
                                <span className="text-sm font-medium text-slate-700">
                                  {sub.nome}
                                </span>
                              </div>

                              <button
                                onClick={() =>
                                  excluirSubcategoria(categoria.id, sub.id)
                                }
                                className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                              >
                                Excluir
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 rounded-2xl border border-dashed border-slate-300 p-4">
                      <p className="text-sm font-semibold text-slate-700">
                        Nova subcategoria
                      </p>

                      <div className="mt-3 grid gap-3">
                        <input
                          value={rascunho.nome}
                          onChange={(evento) =>
                            setRascunhoSub((atual) => ({
                              ...atual,
                              [categoria.id]: {
                                ...rascunho,
                                nome: evento.target.value,
                              },
                            }))
                          }
                          className={classeInput}
                          placeholder="Ex.: Correntes"
                        />

                        <ImagemUpload
                          valor={rascunho.imagem}
                          aoAlterar={(imagem) =>
                            setRascunhoSub((atual) => ({
                              ...atual,
                              [categoria.id]: { ...rascunho, imagem },
                            }))
                          }
                          tamanho="h-14 w-14"
                        />

                        <button
                          onClick={() => adicionarSubcategoria(categoria.id)}
                          className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
                        >
                          Adicionar subcategoria
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {aba === "fornecedores" ? (
          <section className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                {fornecedorForm.id
                  ? "Editar fornecedor"
                  : "Cadastrar fornecedor"}
              </h2>

              <div className="mt-5 grid gap-4">
                <div>
                  <p className="mb-2 text-sm font-medium text-slate-700">
                    Logo ou foto do fornecedor
                  </p>
                  <ImagemUpload
                    valor={fornecedorForm.imagem}
                    aoAlterar={(imagem) =>
                      setFornecedorForm({ ...fornecedorForm, imagem })
                    }
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,170px)]">
                  {campoFornecedor("nome", "Nome do fornecedor", {
                    placeholder: "Ex.: Atacado Bella",
                  })}
                  {campoFornecedor("codigo", "SKU do fornecedor", {
                    placeholder: "Automático",
                    maiusculo: true,
                  })}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {campoFornecedor("documento", "CNPJ ou CPF", {
                    placeholder: "00.000.000/0000-00",
                    inputMode: "numeric",
                    formatar: formatarDocumento,
                  })}
                  {campoFornecedor("telefone", "Telefone / WhatsApp", {
                    placeholder: "(11) 99999-9999",
                    inputMode: "tel",
                    formatar: formatarTelefone,
                  })}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {campoFornecedor("email", "E-mail", {
                    placeholder: "contato@fornecedor.com",
                    inputMode: "email",
                  })}
                  {campoFornecedor("contato", "Responsável / contato", {
                    placeholder: "Nome da pessoa de contato",
                  })}
                </div>

                <p className="text-sm font-semibold text-slate-700">Endereço</p>

                <div className="grid gap-4 sm:grid-cols-[minmax(0,150px)_minmax(0,1fr)]">
                  {campoFornecedor("cep", "CEP", {
                    placeholder: "00000-000",
                    inputMode: "numeric",
                    formatar: formatarCep,
                  })}
                  {campoFornecedor("rua", "Rua")}
                </div>

                <div className="grid gap-4 sm:grid-cols-[minmax(0,110px)_minmax(0,1fr)]">
                  {campoFornecedor("numero", "Número")}
                  {campoFornecedor("bairro", "Bairro")}
                </div>

                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,100px)]">
                  {campoFornecedor("cidade", "Cidade")}
                  {campoFornecedor("uf", "UF", {
                    placeholder: "SP",
                    maxLength: 2,
                    maiusculo: true,
                  })}
                </div>

                <Campo rotulo="Observações">
                  <textarea
                    value={fornecedorForm.observacoes}
                    onChange={(evento) =>
                      setFornecedorForm({
                        ...fornecedorForm,
                        observacoes: evento.target.value,
                      })
                    }
                    className={`${classeInput} min-h-[72px] resize-y`}
                    placeholder="Prazo de entrega, pedido mínimo, condições de pagamento..."
                  />
                </Campo>

                {erroFornecedor ? (
                  <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
                    {erroFornecedor}
                  </p>
                ) : null}

                <button
                  onClick={salvarFornecedor}
                  className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700"
                >
                  {fornecedorForm.id
                    ? "Salvar alterações"
                    : "Cadastrar fornecedor"}
                </button>

                {fornecedorForm.id ? (
                  <button
                    onClick={() => {
                      setErroFornecedor("");
                      setFornecedorForm(criarFornecedorVazio());
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    Cancelar edição
                  </button>
                ) : null}
              </div>
            </div>

            <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">
                  Fornecedores cadastrados
                </h2>
                <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-semibold text-purple-800">
                  {fornecedores.length}
                </span>
              </div>

              <input
                value={buscaFornecedor}
                onChange={(evento) => setBuscaFornecedor(evento.target.value)}
                className={`${classeInput} mt-4 w-full`}
                placeholder="Buscar por nome, SKU, CNPJ/CPF, telefone ou cidade"
              />

              {fornecedores.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  Nenhum fornecedor cadastrado ainda.
                </p>
              ) : (
                <div className="mt-4 grid gap-3">
                  {fornecedores
                    .filter((item) => {
                      const termo = buscaFornecedor.trim().toLowerCase();

                      if (!termo) return true;

                      return [
                        item.nome,
                        item.codigo,
                        item.documento ?? "",
                        item.telefone,
                        item.cidade,
                      ]
                        .join(" ")
                        .toLowerCase()
                        .includes(termo);
                    })
                    .map((item) => {
                      const vinculados = produtos.filter(
                        (produtoItem) => produtoItem.fornecedorId === item.id,
                      );
                      const investido = vinculados.reduce(
                        (soma, produtoItem) =>
                          soma +
                          produtoItem.valorTotalCompra +
                          produtoItem.freteTotal +
                          produtoItem.embalagemTotal,
                        0,
                      );
                      const unidades = vinculados.reduce(
                        (soma, produtoItem) => soma + estoqueTotal(produtoItem),
                        0,
                      );

                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-slate-200 p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <Miniatura
                                src={item.imagem}
                                nome={item.nome}
                                className="h-14 w-14"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900">
                                  {item.nome}
                                </p>
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                  SKU {item.codigo}
                                </span>
                              </div>
                            </div>

                            <div className="flex shrink-0 gap-2">
                              <button
                                onClick={() => editarFornecedor(item)}
                                className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                              >
                                Editar
                              </button>
                              <button
                                onClick={() => excluirFornecedor(item.id)}
                                className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                              >
                                Excluir
                              </button>
                            </div>
                          </div>

                          <div className="mt-3 space-y-1 break-words text-xs text-slate-600">
                            {item.documento ? <p>🪪 {item.documento}</p> : null}
                            {item.telefone ? <p>📞 {item.telefone}</p> : null}
                            {item.email ? <p>✉️ {item.email}</p> : null}
                            {item.contato ? <p>👤 {item.contato}</p> : null}
                            {resumoEndereco(item) ? (
                              <p>📍 {resumoEndereco(item)}</p>
                            ) : null}
                            {item.observacoes ? (
                              <p className="text-slate-500">
                                {item.observacoes}
                              </p>
                            ) : null}
                          </div>

                          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                            <div className="min-w-0 rounded-xl bg-slate-50 p-2">
                              <p className="text-[11px] text-slate-500">
                                Produtos
                              </p>
                              <p className="text-sm font-bold text-slate-800">
                                {vinculados.length}
                              </p>
                            </div>
                            <div className="min-w-0 rounded-xl bg-slate-50 p-2">
                              <p className="text-[11px] text-slate-500">
                                Em estoque
                              </p>
                              <p className="text-sm font-bold text-slate-800">
                                {unidades} un.
                              </p>
                            </div>
                            <div className="min-w-0 rounded-xl bg-slate-50 p-2">
                              <p className="text-[11px] text-slate-500">
                                Investido
                              </p>
                              <p className="break-words text-sm font-bold text-slate-800">
                                {brl.format(investido)}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </section>
        ) : null}

        {aba === "configuracoes" ? (
          <section className="space-y-6">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["empresa", "Empresa"],
                  ["comercial", "Regras comerciais"],
                  ["cupom", "Cupom"],
                  ["login", "Tela de login"],
                  ["aparencia", "Aparência"],
                  ["dados", "Dados e backup"],
                ] as const
              ).map(([valor, rotulo]) => (
                <button
                  key={valor}
                  onClick={() => setSecaoConfig(valor)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                    secaoConfig === valor
                      ? "bg-purple-600 text-white"
                      : "bg-white text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {rotulo}
                </button>
              ))}
            </div>

            {secaoConfig === "empresa" ? (
              <div className="grid items-start gap-6 xl:grid-cols-2">
                <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Identidade
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Nome, logo e slogan aparecem no cabeçalho do sistema e no
                    cupom.
                  </p>

                  <div className="mt-5 grid gap-4">
                    <div>
                      <p className="mb-2 text-sm font-medium text-slate-700">
                        Logo da empresa
                      </p>
                      <ImagemUpload
                        valor={config.empresa.logo}
                        aoAlterar={(logo) =>
                          atualizarConfig("empresa", { logo })
                        }
                        tamanho="h-24 w-24"
                      />
                    </div>

                    {campoEmpresa("nome", "Nome da empresa", {
                      placeholder: "Ex.: Bella Acessórios",
                    })}
                    {campoEmpresa("razaoSocial", "Razão social")}
                    {campoEmpresa("documento", "CNPJ ou CPF", {
                      placeholder: "00.000.000/0000-00",
                      inputMode: "numeric",
                      formatar: formatarDocumento,
                    })}
                    {campoEmpresa("slogan", "Slogan ou descrição curta", {
                      placeholder: "Ex.: Beleza que cabe no seu bolso",
                    })}
                  </div>
                </div>

                <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Contato e endereço
                  </h2>

                  <div className="mt-5 grid gap-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      {campoEmpresa("telefone", "Telefone / WhatsApp", {
                        placeholder: "(11) 99999-9999",
                        inputMode: "tel",
                        formatar: formatarTelefone,
                      })}
                      {campoEmpresa("email", "E-mail", {
                        placeholder: "contato@suaempresa.com",
                        inputMode: "email",
                      })}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      {campoEmpresa("site", "Site", {
                        placeholder: "www.suaempresa.com",
                        inputMode: "url",
                      })}
                      {campoEmpresa("instagram", "Instagram", {
                        placeholder: "@suaempresa",
                      })}
                    </div>

                    <p className="text-sm font-semibold text-slate-700">
                      Endereço
                    </p>

                    <div className="grid gap-4 sm:grid-cols-[minmax(0,150px)_minmax(0,1fr)]">
                      {campoEmpresa("cep", "CEP", {
                        placeholder: "00000-000",
                        inputMode: "numeric",
                        formatar: formatarCep,
                      })}
                      {campoEmpresa("rua", "Rua")}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-[minmax(0,110px)_minmax(0,1fr)]">
                      {campoEmpresa("numero", "Número")}
                      {campoEmpresa("bairro", "Bairro")}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,100px)]">
                      {campoEmpresa("cidade", "Cidade")}
                      {campoEmpresa("uf", "UF", {
                        placeholder: "SP",
                        maxLength: 2,
                        maiusculo: true,
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {secaoConfig === "comercial" ? (
              <div className="grid items-start gap-6 xl:grid-cols-2">
                <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Padrões de precificação
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Valores iniciais de todo produto novo. Você ainda pode
                    ajustar produto por produto.
                  </p>

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <Campo rotulo="Taxa de cartão (%)">
                      <CampoNumero
                        valor={config.comercial.taxaCartao}
                        aoAlterar={(valor) =>
                          atualizarConfig("comercial", { taxaCartao: valor })
                        }
                        className={classeInput}
                      />
                    </Campo>
                    <Campo rotulo="Impostos sobre venda (%)">
                      <CampoNumero
                        valor={config.comercial.impostos}
                        aoAlterar={(valor) =>
                          atualizarConfig("comercial", { impostos: valor })
                        }
                        className={classeInput}
                      />
                    </Campo>
                    <Campo rotulo="Custo fixo rateado (%)">
                      <CampoNumero
                        valor={config.comercial.custoFixoRateado}
                        aoAlterar={(valor) =>
                          atualizarConfig("comercial", {
                            custoFixoRateado: valor,
                          })
                        }
                        className={classeInput}
                      />
                    </Campo>

                    {varejoAtivo ? (
                      <Campo rotulo="Margem desejada no varejo (%)">
                        <CampoNumero
                          valor={config.comercial.margemVarejo}
                          aoAlterar={(valor) =>
                            atualizarConfig("comercial", {
                              margemVarejo: valor,
                            })
                          }
                          className={classeInput}
                        />
                      </Campo>
                    ) : null}

                    {atacadoAtivo ? (
                      <Campo rotulo="Margem desejada no atacado (%)">
                        <CampoNumero
                          valor={config.comercial.margemAtacado}
                          aoAlterar={(valor) =>
                            atualizarConfig("comercial", {
                              margemAtacado: valor,
                            })
                          }
                          className={classeInput}
                        />
                      </Campo>
                    ) : null}
                  </div>
                </div>

                <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Vendas, estoque e metas
                  </h2>

                  <div className="mt-5 grid gap-4">
                    <div>
                      <p className="mb-1 text-sm font-medium text-slate-700">
                        Tipos de venda
                      </p>
                      <p className="mb-2 text-xs text-slate-500">
                        Ative o que a loja pratica. Pelo menos um tipo precisa
                        ficar ativo. Para desativar um, ative o outro antes.
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Caixa
                          rotulo="Venda no varejo"
                          marcado={varejoAtivo}
                          aoAlterar={(valor) =>
                            alternarModalidadeVenda("varejo", valor)
                          }
                        />
                        <Caixa
                          rotulo="Venda no atacado"
                          marcado={atacadoAtivo}
                          aoAlterar={(valor) =>
                            alternarModalidadeVenda("atacado", valor)
                          }
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Campo rotulo="Alerta de estoque baixo (unidades)">
                        <CampoNumero
                          valor={config.comercial.estoqueBaixo}
                          aoAlterar={(valor) =>
                            atualizarConfig("comercial", {
                              estoqueBaixo: valor,
                            })
                          }
                          decimais={0}
                          className={classeInput}
                        />
                      </Campo>
                      <Campo rotulo="Desconto máximo no PDV (%)">
                        <CampoNumero
                          valor={config.comercial.descontoMaximo}
                          aoAlterar={(valor) =>
                            atualizarConfig("comercial", {
                              descontoMaximo: Math.min(100, valor),
                            })
                          }
                          className={classeInput}
                        />
                      </Campo>
                    </div>

                    <Campo rotulo="Meta de faturamento mensal (R$)">
                      <CampoNumero
                        valor={config.comercial.metaMensal}
                        aoAlterar={(valor) =>
                          atualizarConfig("comercial", { metaMensal: valor })
                        }
                        className={classeInput}
                      />
                    </Campo>

                    <div>
                      <p className="mb-2 text-sm font-medium text-slate-700">
                        Formas de pagamento aceitas
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {formasPagamento.map((forma) => (
                          <Caixa
                            key={forma}
                            rotulo={forma}
                            marcado={
                              config.comercial.formasAtivas[forma] !== false
                            }
                            aoAlterar={(valor) =>
                              alternarFormaPagamento(forma, valor)
                            }
                          />
                        ))}
                      </div>
                    </div>

                    <Campo rotulo="Forma de pagamento padrão">
                      <select
                        value={config.comercial.formaPagamentoPadrao}
                        onChange={(evento) =>
                          atualizarConfig("comercial", {
                            formaPagamentoPadrao: evento.target
                              .value as FormaPagamento,
                          })
                        }
                        className={classeInput}
                      >
                        {formasPagamento
                          .filter(
                            (forma) =>
                              config.comercial.formasAtivas[forma] !== false,
                          )
                          .map((forma) => (
                            <option key={forma} value={forma}>
                              {forma}
                            </option>
                          ))}
                      </select>
                    </Campo>

                    <Caixa
                      rotulo="Exigir nome do cliente para finalizar a venda"
                      marcado={config.comercial.exigirCliente}
                      aoAlterar={(valor) =>
                        atualizarConfig("comercial", { exigirCliente: valor })
                      }
                    />
                  </div>
                </div>
              </div>
            ) : null}

            {secaoConfig === "cupom" ? (
              <div className="grid items-start gap-6 xl:grid-cols-2">
                <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Modelo do cupom
                  </h2>

                  <div className="mt-5 grid gap-4">
                    <Campo rotulo="Título do cupom">
                      <input
                        value={config.cupom.titulo}
                        onChange={(evento) =>
                          atualizarConfig("cupom", {
                            titulo: evento.target.value,
                          })
                        }
                        className={classeInput}
                      />
                    </Campo>

                    <Campo rotulo="Mensagem de rodapé">
                      <textarea
                        value={config.cupom.rodape}
                        onChange={(evento) =>
                          atualizarConfig("cupom", {
                            rodape: evento.target.value,
                          })
                        }
                        className={`${classeInput} min-h-[88px] resize-y`}
                      />
                    </Campo>

                    <Caixa
                      rotulo="Mostrar logo da empresa"
                      marcado={config.cupom.mostrarLogo}
                      aoAlterar={(valor) =>
                        atualizarConfig("cupom", { mostrarLogo: valor })
                      }
                    />
                    <Caixa
                      rotulo="Mostrar dados da empresa (nome, CNPJ, endereço, telefone)"
                      marcado={config.cupom.mostrarEmpresa}
                      aoAlterar={(valor) =>
                        atualizarConfig("cupom", { mostrarEmpresa: valor })
                      }
                    />
                    <Caixa
                      rotulo="Mostrar aviso “sem valor fiscal”"
                      marcado={config.cupom.mostrarAvisoFiscal}
                      aoAlterar={(valor) =>
                        atualizarConfig("cupom", { mostrarAvisoFiscal: valor })
                      }
                    />
                  </div>
                </div>

                <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Pré-visualização
                  </h2>
                  <div className="mt-4 overflow-auto rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <CupomVisual cupom={cupomExemplo} config={config} semId />
                  </div>
                </div>
              </div>
            ) : null}

            {secaoConfig === "aparencia" ? (
              <div className="space-y-6">
                <div className="rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Paletas rápidas
                  </h2>
                  <div className="mt-4 flex flex-wrap gap-3">
                    {presetsCor.map((preset) => (
                      <button
                        key={preset.nome}
                        onClick={() => aplicarPreset(preset)}
                        className="flex items-center gap-2 rounded-full border border-slate-200 py-1 pl-1 pr-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        <span className="flex h-7 w-12 overflow-hidden rounded-full">
                          <span
                            className="h-full flex-1"
                            style={{
                              backgroundColor: preset.primaria || "#9333ea",
                            }}
                          />
                          <span
                            className="h-full flex-1"
                            style={{
                              backgroundColor: preset.secundaria || "#c026d3",
                            }}
                          />
                        </span>
                        {preset.nome}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Cores por função
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Escolha a cor principal de cada função. O sistema gera os
                    tons claros e escuros automaticamente. Para controlar cada
                    tom, use o ajuste fino abaixo.
                  </p>

                  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {familiasCor
                      .filter((familia) => familia.id !== "slate")
                      .map((familia) => (
                        <div
                          key={familia.id}
                          className="min-w-0 rounded-2xl border border-slate-200 p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-800">
                                {familia.nome}
                              </p>
                              <p className="text-xs text-slate-500">
                                {familia.descricao}
                              </p>
                            </div>
                            <input
                              type="color"
                              value={corAtual(`${familia.id}-600`)}
                              onChange={(evento) =>
                                aplicarEscala(familia.id, evento.target.value)
                              }
                              className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                            />
                          </div>

                          <div className="mt-3 flex h-6 overflow-hidden rounded-lg">
                            {familia.tons.map((tom) => (
                              <span
                                key={tom}
                                title={`${familia.id}-${tom}`}
                                className="h-full flex-1"
                                style={{
                                  backgroundColor: corAtual(
                                    `${familia.id}-${tom}`,
                                  ),
                                }}
                              />
                            ))}
                          </div>

                          <button
                            onClick={() => restaurarFamilia(familia.id)}
                            className="mt-3 text-xs font-semibold text-slate-500 hover:text-slate-800"
                          >
                            Restaurar padrão
                          </button>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="grid items-start gap-6 xl:grid-cols-2">
                  <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
                    <h2 className="text-lg font-bold text-slate-900">
                      Layout e campos
                    </h2>

                    <div className="mt-5 grid gap-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-700">
                            Cor do texto digitado nos campos
                          </p>
                          <p className="text-xs text-slate-500">
                            Não altera a cor dos placeholders.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={config.aparencia.corTextoCampos || "#5e6278"}
                            onChange={(evento) =>
                              atualizarConfig("aparencia", {
                                corTextoCampos: evento.target.value,
                              })
                            }
                            className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                          />
                          <button
                            onClick={() =>
                              atualizarConfig("aparencia", {
                                corTextoCampos: "#5e6278",
                              })
                            }
                            className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                          >
                            Padrão
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-700">
                            Cor de fundo da página
                          </p>
                          <p className="text-xs text-slate-500">
                            Sem escolha, usa o neutro claro.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={
                              config.aparencia.corFundo || corAtual("slate-100")
                            }
                            onChange={(evento) =>
                              atualizarConfig("aparencia", {
                                corFundo: evento.target.value,
                              })
                            }
                            className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                          />
                          <button
                            onClick={() =>
                              atualizarConfig("aparencia", { corFundo: "" })
                            }
                            className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                          >
                            Padrão
                          </button>
                        </div>
                      </div>

                      <Caixa
                        rotulo="Cabeçalho com degradê (primária + secundária)"
                        marcado={config.aparencia.cabecalhoGradiente}
                        aoAlterar={(valor) =>
                          atualizarConfig("aparencia", {
                            cabecalhoGradiente: valor,
                          })
                        }
                      />

                      <div>
                        <p className="mb-2 text-sm font-medium text-slate-700">
                          Estilo dos cantos
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {(
                            [
                              ["reto", "Retos"],
                              ["padrao", "Padrão"],
                              ["arredondado", "Bem arredondados"],
                            ] as const
                          ).map(([valor, rotulo]) => (
                            <button
                              key={valor}
                              onClick={() =>
                                atualizarConfig("aparencia", { cantos: valor })
                              }
                              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                                config.aparencia.cantos === valor
                                  ? "bg-purple-600 text-white"
                                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                              }`}
                            >
                              {rotulo}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
                    <h2 className="text-lg font-bold text-slate-900">
                      Pré-visualização
                    </h2>

                    <div className="mt-4 space-y-4">
                      <div className="flex flex-wrap gap-2">
                        <span className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white">
                          Primária
                        </span>
                        <span className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
                          Finalizar venda
                        </span>
                        <span className="rounded-xl bg-rose-100 px-4 py-2 text-sm font-semibold text-rose-700">
                          Excluir
                        </span>
                        <span className="rounded-xl bg-amber-100 px-4 py-2 text-sm font-semibold text-amber-800">
                          Estoque baixo
                        </span>
                      </div>

                      <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sm font-medium text-sky-800">
                        Bloco de compra
                      </div>

                      <div className="rounded-2xl bg-purple-50 p-3 text-sm font-medium text-purple-800">
                        Preço sugerido: {brl.format(129.9)}
                      </div>

                      <div className="h-3 rounded-full bg-slate-100">
                        <div className="h-3 w-2/3 rounded-full bg-gradient-to-r from-fuchsia-500 to-purple-600" />
                      </div>

                      <input
                        readOnly
                        value="Texto digitado"
                        className={`${classeInput} w-full`}
                      />
                      <input
                        readOnly
                        placeholder="Placeholder"
                        className={`${classeInput} w-full`}
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Ajuste fino de cada cor
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        Cada tom abaixo é usado em um ponto do sistema. As
                        alterações aparecem na hora.
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        atualizarConfig("aparencia", {
                          cores: {},
                          corFundo: "",
                          corTextoCampos: "#5e6278",
                          cantos: "padrao",
                          cabecalhoGradiente: true,
                        })
                      }
                      className="rounded-xl bg-rose-100 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-200"
                    >
                      Restaurar tudo
                    </button>
                  </div>

                  <div className="mt-5 space-y-3">
                    {familiasCor.map((familia) => (
                      <details
                        key={familia.id}
                        className="rounded-2xl border border-slate-200 p-4"
                      >
                        <summary className="flex cursor-pointer items-center justify-between gap-3">
                          <span className="font-semibold text-slate-800">
                            {familia.nome}
                            <span className="ml-2 text-xs font-normal text-slate-500">
                              {familia.descricao}
                            </span>
                          </span>
                          <span className="flex h-5 w-32 shrink-0 overflow-hidden rounded-md">
                            {familia.tons.map((tom) => (
                              <span
                                key={tom}
                                className="h-full flex-1"
                                style={{
                                  backgroundColor: corAtual(
                                    `${familia.id}-${tom}`,
                                  ),
                                }}
                              />
                            ))}
                          </span>
                        </summary>

                        <div className="mt-4 grid gap-3 md:grid-cols-2">
                          {familia.tons.map((tom) => {
                            const token = `${familia.id}-${tom}`;
                            const alterada =
                              config.aparencia.cores[token] !== undefined;

                            return (
                              <div
                                key={token}
                                className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-slate-700">
                                    {familia.nome} {tom}
                                  </p>
                                  <p className="truncate text-xs text-slate-500">
                                    {rotuloTom[tom]}
                                  </p>
                                </div>

                                <div className="flex shrink-0 items-center gap-2">
                                  <span className="text-xs font-mono text-slate-500">
                                    {corAtual(token)}
                                  </span>
                                  <input
                                    type="color"
                                    value={corAtual(token)}
                                    onChange={(evento) =>
                                      definirCor(token, evento.target.value)
                                    }
                                    className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                                  />
                                  {alterada ? (
                                    <button
                                      onClick={() => restaurarCor(token)}
                                      className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                                    >
                                      Padrão
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </details>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {secaoConfig === "login" ? (
              <ConfiguracaoLogin config={config} />
            ) : null}

            {secaoConfig === "dados" ? (
              <div className="grid items-start gap-6 xl:grid-cols-2">
                <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Backup e restauração
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Os dados ficam salvos neste navegador. Exporte um backup com
                    frequência e antes de trocar de computador ou limpar o
                    navegador.
                  </p>

                  <div className="mt-5 grid gap-3">
                    <button
                      onClick={exportarBackup}
                      className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700"
                    >
                      Exportar backup (JSON)
                    </button>

                    <label className="cursor-pointer rounded-xl border border-slate-300 bg-white px-5 py-3 text-center font-semibold text-slate-700 transition hover:bg-slate-50">
                      Importar backup
                      <input
                        type="file"
                        accept="application/json,.json"
                        onChange={importarBackup}
                        className="hidden"
                      />
                    </label>

                    <button
                      onClick={apagarDados}
                      className="rounded-xl bg-rose-100 px-5 py-3 font-semibold text-rose-700 transition hover:bg-rose-200"
                    >
                      Apagar produtos, vendas, cupons e fornecedores
                    </button>

                    {mensagemDados ? (
                      <p className="rounded-xl bg-slate-100 px-4 py-2 text-center text-sm font-medium text-slate-700">
                        {mensagemDados}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Resumo dos dados
                  </h2>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    {[
                      ["Produtos", produtos.length],
                      [
                        "Variações",
                        produtos.reduce(
                          (soma, item) => soma + item.variacoes.length,
                          0,
                        ),
                      ],
                      ["Vendas (itens)", vendas.length],
                      ["Cupons", cupons.length],
                      ["Fornecedores", fornecedores.length],
                      ["Categorias", categorias.length],
                    ].map(([rotulo, valor]) => (
                      <div key={rotulo} className="rounded-2xl bg-slate-50 p-4">
                        <p className="text-xs text-slate-500">{rotulo}</p>
                        <p className="mt-1 text-2xl font-bold text-slate-900">
                          {valor}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        {aba === "pdv" ? (
          <section className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <div className="space-y-6">
              <div className="rounded-3xl bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-slate-900">
                    Escolher produto
                  </h2>
                  {!modoCaixa ? (
                    <button
                      onClick={entrarModoCaixa}
                      className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
                    >
                      Modo caixa (tela cheia)
                    </button>
                  ) : null}
                </div>

                <input
                  value={busca}
                  onChange={(evento) => setBusca(evento.target.value)}
                  className={`${classeInput} mt-4 w-full`}
                  placeholder="Buscar por nome, SKU, cor, tamanho ou sabor"
                />

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      setFiltroCategoria("");
                      setFiltroSub("");
                    }}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      filtroCategoria === ""
                        ? "border-purple-500 bg-purple-600 text-white"
                        : "border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Todas
                  </button>

                  {categorias.map((categoria) => (
                    <button
                      key={categoria.id}
                      onClick={() => {
                        setFiltroCategoria(categoria.id);
                        setFiltroSub("");
                      }}
                      className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-semibold transition ${
                        filtroCategoria === categoria.id
                          ? "border-purple-500 bg-purple-50 text-purple-800"
                          : "border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <Miniatura
                        src={categoria.imagem}
                        nome={categoria.nome}
                        className="h-6 w-6 rounded-full text-xs"
                      />
                      {categoria.nome}
                    </button>
                  ))}
                </div>

                {categoriaFiltro && categoriaFiltro.subcategorias.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {categoriaFiltro.subcategorias.map((sub) => (
                      <button
                        key={sub.id}
                        onClick={() =>
                          setFiltroSub(filtroSub === sub.id ? "" : sub.id)
                        }
                        className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-medium transition ${
                          filtroSub === sub.id
                            ? "border-fuchsia-500 bg-fuchsia-50 text-fuchsia-800"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <Miniatura
                          src={sub.imagem}
                          nome={sub.nome}
                          className="h-5 w-5 rounded-full text-[10px]"
                        />
                        {sub.nome}
                      </button>
                    ))}
                  </div>
                ) : null}

                {produtosFiltrados.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    Nenhum produto encontrado.
                  </p>
                ) : (
                  <div className="mt-4 grid max-h-96 gap-3 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
                    {produtosFiltrados.map((item) => {
                      const selecionado = item.id === itemPdv.produtoId;
                      const semEstoque = estoqueTotal(item) <= 0;

                      return (
                        <button
                          key={item.id}
                          onClick={() => selecionarProdutoPdv(item)}
                          className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition ${
                            selecionado
                              ? "border-purple-500 bg-purple-50 ring-2 ring-purple-200"
                              : "border-slate-200 hover:bg-slate-50"
                          } ${semEstoque ? "opacity-60" : ""}`}
                        >
                          <Miniatura
                            src={imagemDoProduto(item)}
                            nome={item.nome}
                            className="h-14 w-14"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-800">
                              {item.nome}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {item.categoriaId
                                ? nomeCategoria(item.categoriaId)
                                : "Sem categoria"}
                            </p>
                            {item.variacoes.some(
                              (variacao) =>
                                rotuloVariacao(
                                  item,
                                  variacao,
                                  todosAtributos,
                                ) !== "Único",
                            ) ? (
                              <p className="truncate text-[11px] text-slate-400">
                                {item.variacoes
                                  .map((variacao) =>
                                    rotuloVariacao(
                                      item,
                                      variacao,
                                      todosAtributos,
                                    ),
                                  )
                                  .join(" · ")}
                              </p>
                            ) : null}
                            <p className="text-xs font-semibold text-purple-700">
                              {brl.format(
                                precoProduto(item, itemPdv.modalidade),
                              )}
                            </p>
                            <p
                              className={`text-xs ${
                                semEstoque ? "text-rose-600" : "text-slate-500"
                              }`}
                            >
                              {semEstoque
                                ? "Sem estoque"
                                : `${estoqueTotal(item)} em estoque`}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-3xl bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Adicionar item
                </h2>

                {produtoPdv ? (
                  <div className="mt-4 flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                    <Miniatura
                      src={imagemDoProduto(produtoPdv)}
                      nome={produtoPdv.nome}
                      className="h-16 w-16"
                    />
                    <div>
                      <p className="font-semibold text-slate-800">
                        {produtoPdv.nome}
                      </p>
                      <p className="text-xs text-slate-500">
                        {produtoPdv.categoriaId
                          ? produtoPdv.subcategoriaId
                            ? nomeSubcategoria(
                                produtoPdv.categoriaId,
                                produtoPdv.subcategoriaId,
                              )
                            : nomeCategoria(produtoPdv.categoriaId)
                          : "Sem categoria"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-slate-500">
                    Selecione um produto acima para continuar.
                  </p>
                )}

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Campo rotulo="Variação" className="sm:col-span-2">
                    <select
                      value={itemPdv.varianteId}
                      disabled={!produtoPdv}
                      onChange={(evento) =>
                        setItemPdv({
                          ...itemPdv,
                          varianteId: evento.target.value,
                        })
                      }
                      className={classeInput}
                    >
                      {!produtoPdv ? <option value="">—</option> : null}
                      {(produtoPdv?.variacoes ?? []).map((variacao) => (
                        <option
                          key={variacao.id}
                          value={variacao.id}
                          disabled={variacao.estoque <= 0}
                        >
                          {rotuloVariacao(
                            produtoPdv!,
                            variacao,
                            todosAtributos,
                          )}
                          {variacao.sku ? ` • ${variacao.sku}` : ""} — estoque{" "}
                          {variacao.estoque}
                        </option>
                      ))}
                    </select>
                  </Campo>

                  <Campo rotulo="Modalidade">
                    <select
                      value={itemPdv.modalidade}
                      onChange={(evento) => {
                        const modalidade = evento.target.value as Modalidade;

                        setItemPdv({
                          ...itemPdv,
                          modalidade,
                          precoPraticado: produtoPdv
                            ? precoProduto(produtoPdv, modalidade)
                            : 0,
                        });
                      }}
                      className={classeInput}
                    >
                      {modalidadesAtivas.map((item) => (
                        <option key={item.valor} value={item.valor}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </Campo>

                  <Campo rotulo="Quantidade">
                    <CampoNumero
                      valor={itemPdv.quantidade}
                      aoAlterar={(valor) =>
                        setItemPdv({ ...itemPdv, quantidade: valor })
                      }
                      decimais={0}
                      minimo={1}
                      className={classeInput}
                    />
                  </Campo>

                  <Campo
                    rotulo="Preço praticado por unidade (R$)"
                    className="sm:col-span-2"
                  >
                    <CampoNumero
                      valor={itemPdv.precoPraticado}
                      aoAlterar={(valor) =>
                        setItemPdv({ ...itemPdv, precoPraticado: valor })
                      }
                      className={classeInput}
                    />
                  </Campo>
                </div>

                {erroPdv ? (
                  <p className="mt-4 rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
                    {erroPdv}
                  </p>
                ) : null}

                <button
                  onClick={adicionarAoCarrinho}
                  className="mt-4 rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700"
                >
                  Adicionar ao carrinho
                </button>
              </div>

              <div className="rounded-3xl bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">Carrinho</h2>

                {carrinho.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    Nenhum item adicionado.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[620px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-3">Produto</th>
                          <th className="py-3">Modalidade</th>
                          <th className="py-3">Qtd.</th>
                          <th className="py-3">Unitário</th>
                          <th className="py-3">Total</th>
                          <th className="py-3"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {carrinho.map((item, indice) => {
                          const produtoItem = produtos.find(
                            (p) => p.id === item.produtoId,
                          );
                          const variacaoItem = produtoItem?.variacoes.find(
                            (v) => v.id === item.varianteId,
                          );

                          return (
                            <tr
                              key={`${item.varianteId}-${indice}`}
                              className="border-b border-slate-100 text-slate-700"
                            >
                              <td className="py-3">
                                <div className="flex items-center gap-3">
                                  <Miniatura
                                    src={
                                      produtoItem
                                        ? imagemDoProduto(produtoItem)
                                        : ""
                                    }
                                    nome={produtoItem?.nome ?? "?"}
                                  />
                                  <div>
                                    <p className="font-medium">
                                      {produtoItem?.nome ?? "Produto removido"}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                      {produtoItem && variacaoItem
                                        ? rotuloVariacao(
                                            produtoItem,
                                            variacaoItem,
                                            todosAtributos,
                                          )
                                        : "—"}
                                      {variacaoItem?.sku
                                        ? ` • SKU ${variacaoItem.sku}`
                                        : ""}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 capitalize">
                                {item.modalidade}
                              </td>
                              <td className="py-3">{item.quantidade}</td>
                              <td className="py-3">
                                {brl.format(item.precoPraticado)}
                              </td>
                              <td className="py-3 font-semibold">
                                {brl.format(
                                  item.quantidade * item.precoPraticado,
                                )}
                              </td>
                              <td className="py-3">
                                <button
                                  onClick={() => removerDoCarrinho(indice)}
                                  className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                                >
                                  Remover
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="h-fit space-y-4 rounded-3xl bg-white p-6 shadow-sm lg:sticky lg:top-6">
              <h2 className="text-lg font-bold text-slate-900">Fechamento</h2>

              <Campo rotulo="Nome do cliente (opcional)">
                <input
                  value={cliente}
                  onChange={(evento) => setCliente(evento.target.value)}
                  className={classeInput}
                  placeholder="Ex.: Maria Silva"
                />
              </Campo>

              <Campo rotulo="Forma de pagamento">
                <select
                  value={formaPagamento}
                  onChange={(evento) =>
                    setFormaPagamento(evento.target.value as FormaPagamento)
                  }
                  className={classeInput}
                >
                  {formasPagamento
                    .filter(
                      (item) => config.comercial.formasAtivas[item] !== false,
                    )
                    .map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                </select>
              </Campo>

              <Campo
                rotulo={
                  config.comercial.descontoMaximo < 100
                    ? `Desconto (R$) - máx. ${config.comercial.descontoMaximo}%`
                    : "Desconto (R$)"
                }
              >
                <CampoNumero
                  valor={desconto}
                  aoAlterar={setDesconto}
                  className={classeInput}
                />
              </Campo>

              <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{brl.format(subtotalCarrinho)}</span>
                </div>
                <div className="mt-1 flex justify-between">
                  <span>Desconto</span>
                  <span>-{brl.format(descontoAplicado)}</span>
                </div>
                <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-lg font-bold text-slate-900">
                  <span>Total</span>
                  <span>{brl.format(totalCarrinho)}</span>
                </div>
              </div>

              <button
                onClick={finalizarVenda}
                className="w-full rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white transition hover:bg-emerald-700"
              >
                Finalizar venda e gerar cupom
              </button>
            </div>

            <div className="rounded-3xl bg-white p-6 shadow-sm lg:col-span-2">
              <h2 className="text-lg font-bold text-slate-900">
                Cupons emitidos
              </h2>

              {cupons.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  Nenhum cupom emitido ainda.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-3">Cupom</th>
                        <th className="py-3">Data</th>
                        <th className="py-3">Cliente</th>
                        <th className="py-3">Pagamento</th>
                        <th className="py-3">Itens</th>
                        <th className="py-3">Total</th>
                        <th className="py-3">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cupons.map((item) => (
                        <tr
                          key={item.id}
                          className="border-b border-slate-100 text-slate-700"
                        >
                          <td className="py-3 font-medium">
                            {String(item.numero).padStart(6, "0")}
                          </td>
                          <td className="py-3">
                            {new Date(item.dataHora).toLocaleString("pt-BR")}
                          </td>
                          <td className="py-3">{item.cliente || "—"}</td>
                          <td className="py-3">{item.formaPagamento}</td>
                          <td className="py-3">{item.itens.length}</td>
                          <td className="py-3 font-semibold">
                            {brl.format(item.total)}
                          </td>
                          <td className="py-3">
                            <div className="flex gap-2">
                              <button
                                onClick={() => abrirCupom(item)}
                                className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                              >
                                Ver cupom
                              </button>
                              <button
                                onClick={() => excluirCupom(item.id)}
                                className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                              >
                                Excluir
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        ) : null}

        {aba === "dashboard" ? (
          <section className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card
                titulo="Faturamento"
                valor={brl.format(indicadores.faturamento)}
                descricao={`${indicadores.totalVendas} cupons emitidos`}
              />
              <Card
                titulo="Custo dos produtos vendidos"
                valor={brl.format(indicadores.custoTotal)}
                descricao="Custo unitário multiplicado pela quantidade vendida"
              />
              <Card
                titulo="Custos embutidos"
                valor={brl.format(indicadores.custosEmbutidosTotal)}
                descricao="Taxas, impostos e custos fixos"
              />
              <Card
                titulo="Lucro líquido"
                valor={brl.format(indicadores.lucroLiquidoTotal)}
                destaque={
                  indicadores.lucroLiquidoTotal >= 0 ? "positivo" : "negativo"
                }
                descricao={`Margem líquida: ${indicadores.margemLiquida.toFixed(2)}%`}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card
                titulo="Lucro bruto"
                valor={brl.format(indicadores.lucroBrutoTotal)}
                destaque={
                  indicadores.lucroBrutoTotal >= 0 ? "positivo" : "negativo"
                }
                descricao={`Margem bruta: ${indicadores.margemBruta.toFixed(2)}%`}
              />
              <Card
                titulo="Margem líquida média"
                valor={`${indicadores.margemLiquida.toFixed(2)}%`}
                destaque={
                  indicadores.margemLiquida >= 0 ? "positivo" : "negativo"
                }
                descricao="Lucro líquido dividido pelo faturamento"
              />
              <Card
                titulo="Valor em estoque (custo)"
                valor={brl.format(indicadores.valorEstoque)}
                descricao="Custo unitário vezes o estoque de cada variação"
              />
              <Card
                titulo="Unidades em estoque"
                valor={String(indicadores.unidadesEstoque)}
                descricao="Soma de todas as variações"
              />
            </div>

            {config.comercial.metaMensal > 0 ? (
              <div className="rounded-3xl bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    Meta de faturamento do mês
                  </h2>
                  <span className="text-sm font-semibold text-slate-700">
                    {brl.format(indicadores.faturamentoMes)} de{" "}
                    {brl.format(config.comercial.metaMensal)}
                  </span>
                </div>

                <div className="mt-4 h-4 rounded-full bg-slate-100">
                  <div
                    className="h-4 rounded-full bg-gradient-to-r from-fuchsia-500 to-purple-600"
                    style={{
                      width: `${Math.min(
                        100,
                        (indicadores.faturamentoMes /
                          config.comercial.metaMensal) *
                          100,
                      )}%`,
                    }}
                  />
                </div>

                <p className="mt-2 text-xs text-slate-500">
                  {Math.round(
                    (indicadores.faturamentoMes / config.comercial.metaMensal) *
                      100,
                  )}
                  % da meta atingida.
                </p>
              </div>
            ) : null}

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-3xl bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Faturamento por categoria
                </h2>
                <BarraLista
                  itens={indicadores.listaCategorias}
                  vazio="Registre vendas para visualizar este gráfico."
                />
              </div>

              <div className="rounded-3xl bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Faturamento por subcategoria
                </h2>
                <BarraLista
                  itens={indicadores.listaSubcategorias}
                  vazio="Registre vendas para visualizar este gráfico."
                />
              </div>
            </div>

            {indicadores.listaAtributos.length > 0 ? (
              <div className="grid items-start gap-6 lg:grid-cols-2">
                {indicadores.listaAtributos.map((atributo) => (
                  <div
                    key={atributo.id}
                    className="rounded-3xl bg-white p-6 shadow-sm"
                  >
                    <h2 className="text-lg font-bold text-slate-900">
                      Faturamento por {atributo.nome.toLowerCase()}
                    </h2>
                    <BarraLista itens={atributo.itens} vazio="Sem vendas." />
                  </div>
                ))}
              </div>
            ) : null}

            {indicadores.listaEstoqueAtributos.length > 0 ? (
              <div className="grid items-start gap-6 lg:grid-cols-2">
                {indicadores.listaEstoqueAtributos.map((atributo) => (
                  <div
                    key={atributo.id}
                    className="rounded-3xl bg-white p-6 shadow-sm"
                  >
                    <h2 className="text-lg font-bold text-slate-900">
                      Estoque por {atributo.nome.toLowerCase()}
                    </h2>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {atributo.itens.map(([valorAtributo, quantidade]) => (
                        <span
                          key={valorAtributo}
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            quantidade <= config.comercial.estoqueBaixo
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {valorAtributo}: {quantidade} un.
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {indicadores.listaFornecedoresVenda.length > 0 ||
            indicadores.listaFornecedoresCompra.length > 0 ? (
              <div className="grid items-start gap-6 lg:grid-cols-2">
                <div className="rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Faturamento por fornecedor
                  </h2>
                  <BarraLista
                    itens={indicadores.listaFornecedoresVenda}
                    vazio="Registre vendas para visualizar este gráfico."
                  />
                </div>

                <div className="rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Investimento em compras por fornecedor
                  </h2>
                  <BarraLista
                    itens={indicadores.listaFornecedoresCompra}
                    vazio="Cadastre produtos com valores de compra."
                  />
                </div>
              </div>
            ) : null}

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-3xl bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Variações mais vendidas
                </h2>

                {indicadores.melhoresVariacoes.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    Registre vendas para visualizar o ranking.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {indicadores.melhoresVariacoes.map((item, indice) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Miniatura
                            src={item.imagem}
                            nome={item.nome}
                            className="h-12 w-12"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-800">
                              {indice + 1}. {item.nome}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {item.rotulo}
                              {item.sku ? ` • SKU ${item.sku}` : ""} •{" "}
                              {item.quantidade} un.
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-semibold text-slate-800">
                            {brl.format(item.faturamento)}
                          </p>
                          <p
                            className={`text-xs font-semibold ${
                              item.lucro >= 0
                                ? "text-emerald-600"
                                : "text-rose-600"
                            }`}
                          >
                            Lucro: {brl.format(item.lucro)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-3xl bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Estoque baixo
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Variações com {config.comercial.estoqueBaixo} unidades ou
                  menos.
                </p>

                {indicadores.estoqueBaixo.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    Nenhuma variação com estoque baixo.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {indicadores.estoqueBaixo.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50 p-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Miniatura
                            src={item.imagem}
                            nome={item.nome}
                            className="h-12 w-12"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-800">
                              {item.nome}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {item.rotulo}
                              {item.sku ? ` • SKU ${item.sku}` : ""}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                            item.estoque <= 0
                              ? "bg-rose-100 text-rose-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {item.estoque <= 0
                            ? "Esgotado"
                            : `${item.estoque} un.`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : null}
      </div>

      {cupomAberto ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl bg-slate-100 p-5 shadow-2xl">
            <div className="max-h-[65vh] overflow-auto rounded-2xl border border-slate-300 bg-white py-2">
              <CupomVisual cupom={cupomAberto} config={config} />
            </div>

            {avisoCupom ? (
              <p
                className={`mt-3 rounded-xl px-4 py-2 text-center text-xs font-medium ${
                  avisoCupom.erro
                    ? "bg-rose-50 text-rose-700"
                    : "bg-emerald-50 text-emerald-800"
                }`}
              >
                {avisoCupom.texto}
              </p>
            ) : null}

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button
                onClick={copiarImagemCupom}
                disabled={copiandoImagem}
                className="rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {copiandoImagem ? "Copiando..." : "Copiar para WhatsApp"}
              </button>
              <button
                onClick={fecharCupom}
                className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Fechar
              </button>
            </div>

            <p className="mt-3 text-center text-xs text-slate-500">
              Depois de copiar, abra a conversa no WhatsApp Web e cole com
              Ctrl+V.
            </p>
          </div>
        </div>
      ) : null}
      {confirmandoSaida ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <form
            onSubmit={confirmarSaidaModoCaixa}
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold text-slate-900">
              Sair do modo caixa
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Digite a senha do usuário logado para liberar as demais áreas do
              sistema.
            </p>

            <input
              type="password"
              autoFocus
              autoComplete="current-password"
              value={senhaSaida}
              onChange={(evento) => setSenhaSaida(evento.target.value)}
              placeholder="Senha"
              className={`${classeInput} mt-4 w-full`}
            />

            {erroSaida ? (
              <p className="mt-3 rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
                {erroSaida}
              </p>
            ) : null}

            <div className="mt-5 flex gap-2">
              <button
                type="submit"
                disabled={verificandoSenha || !senhaSaida}
                className="flex-1 rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {verificandoSenha ? "Verificando..." : "Confirmar"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmandoSaida(false)}
                className="rounded-xl border border-slate-300 px-4 py-3 font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </main>
  );
}
