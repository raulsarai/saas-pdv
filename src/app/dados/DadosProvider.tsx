"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toBlob } from "html-to-image";
import { confirmarSenhaSessao } from "../lib/autenticacao";
import {
  Modalidade,
  FormaPagamento,
  Fornecedor,
  Atributo,
  Categoria,
  Variacao,
  Produto,
  Venda,
  ItemCarrinho,
  ItemCupom,
  Cupom,
  AvisoCupom,
  ItemBarra,
  atributosBase,
  modalidades,
  formasPagamento,
  storageKeys,
  classeInput,
  gerarId,
  hojeLocal,
  criarCategoriasPadrao,
  criarVariacao,
  criarProdutoVazio,
  quantidadeTotal,
  calcularCustoUnitario,
  precoProduto,
  rotuloVariacao,
  calcularPrecificacao,
  Periodo,
  somarDias,
  formatarDataCurta,
  horaAgora,
  Configuracoes,
  configuracoesPadrao,
  mesclarConfiguracoes,
  familiasCor,
  gerarEscala,
  criarFornecedorVazio,
} from "../lib/dominio";
import { Campo } from "../components/ui";
import { assinaturaCanonica, produtosMudaram } from "../lib/assinatura";
import { configLoginPadrao } from "../lib/configLogin";
import { confirmar as confirmarDialogo, avisar as avisarDialogo } from "../lib/dialogo";

export type PagamentoVenda = { method: FormaPagamento; amount: number };

export type Aba =
  | "produtos"
  | "categorias"
  | "fornecedores"
  | "pdv"
  | "dashboard"
  | "configuracoes";

function useLogicaDados() {
  const pathname = usePathname();
  const router = useRouter();
  const aba = (pathname.split("/")[1] || "dashboard") as Aba;

  function setAba(valor: Aba) {
    router.push(`/${valor}`);
  }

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
    "empresa" | "comercial" | "cupom" | "aparencia" | "login" | "dados" | "impressora"
  >("empresa");
  const [mensagemDados, setMensagemDados] = useState("");
  const [modoCaixa, setModoCaixa] = useState(false);
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);
  const [senhaSaida, setSenhaSaida] = useState("");
  const [erroSaida, setErroSaida] = useState("");
  const [verificandoSenha, setVerificandoSenha] = useState(false);
  const [mesAtual, setMesAtual] = useState("");
  const [hoje, setHoje] = useState("");
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [salvoEm, setSalvoEm] = useState("");
  const gravouUmaVez = useRef(false);
  const [atributos, setAtributos] = useState<Atributo[]>(atributosBase);
  const [carregado, setCarregado] = useState(false);
  const [erroArmazenamento, setErroArmazenamento] = useState("");
  const liberarEnvio = useRef(false);
  const [disparoSalvar, setDisparoSalvar] = useState(0);
  const [salvandoTudo, setSalvandoTudo] = useState(false);
  const [tickSalvar, setTickSalvar] = useState(0);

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
  const [clientes, setClientes] = useState<{ id: string; nome: string; telefone: string }[]>([]);
  const [cliente, setCliente] = useState("");
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>("Pix");
  const [pagamentos, setPagamentos] = useState<PagamentoVenda[]>([]);
  const [vendedorId, setVendedorId] = useState("");
  const [desconto, setDesconto] = useState(0);
  const [descontoFuncionario, setDescontoFuncionario] = useState(0);
  const [cortesia, setCortesia] = useState(false);
  const [motivoCortesia, setMotivoCortesia] = useState('');
  const [autorizacaoCortesia, setAutorizacaoCortesia] = useState<
    { email: string; senha: string } | null
  >(null);
  const [funcionarioDesconto, setFuncionarioDesconto] = useState<
    { membroId: string; nome: string; papel: 'owner' | 'manager' | 'cashier' } | null
  >(null);
  const [autorizacaoFuncionario, setAutorizacaoFuncionario] = useState<
    { email: string; senha: string } | null
  >(null);
  const [cashbackDisponivel, setCashbackDisponivel] = useState(0);
  const [usarCashback, setUsarCashback] = useState(false);
  const [cashbackValor, setCashbackValor] = useState(0);
  const [consultandoCashback, setConsultandoCashback] = useState(false);
  const [promocoesVitrine, setPromocoesVitrine] = useState<
    { id: string; nome: string; tipo: "percentual" | "preco_fixo"; valor: number; preco_minimo: number; produto_id: string }[]
  >([]);
  const [cotacao, setCotacao] = useState<{
    subtotal: number;
    economia: number;
    temPromocao: boolean;
  } | null>(null);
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
    setHoje(hojeLocal());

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

      if (gravouUmaVez.current) {
        setSalvoEm(horaAgora());
      } else {
        gravouUmaVez.current = true;
      }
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

  const catalogoPronto = useRef(false);
  const catalogoEnviado = useRef("");
  const catalogoFila = useRef<Promise<void>>(Promise.resolve());
  const [catalogoVersao, setCatalogoVersao] = useState(0);

  useEffect(() => {
    if (!carregado) return;

    let cancelado = false;

    async function carregarCatalogo() {
      try {
        const resposta = await fetch("/api/v1/catalog", { cache: "no-store" });

        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

        const dados = (await resposta.json()) as {
          vazio: boolean;
          categorias: Categoria[];
          atributos: Atributo[];
        };

        if (cancelado) return;

        if (!dados.vazio) {
          catalogoEnviado.current = JSON.stringify({
            categorias: dados.categorias,
            atributos: dados.atributos,
          });
          setCategorias(dados.categorias);
          setAtributos(dados.atributos);
        }

        catalogoPronto.current = true;
        setCatalogoVersao((atual) => atual + 1);
      } catch {
        if (!cancelado) {
          setErroArmazenamento(
            "Não foi possível carregar o catálogo do servidor. Usando os dados locais.",
          );
        }
      }
    }

    carregarCatalogo();

    return () => {
      cancelado = true;
    };
  }, [carregado]);

  useEffect(() => {
    if (!catalogoPronto.current || !liberarEnvio.current) return;

    const instantaneo = JSON.stringify({
      categorias,
      atributos: atributos.map(({ id, nome, opcoes }) => ({
        id,
        nome,
        opcoes,
      })),
    });

    if (instantaneo === catalogoEnviado.current) return;

    const temporizador = setTimeout(() => {
      catalogoFila.current = catalogoFila.current.then(async () => {
        try {
          const resposta = await fetch("/api/v1/catalog", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              categorias,
              atributos: atributos.map((atributo) => ({
                ...atributo,
                padrao: atributosBase.some((base) => base.id === atributo.id),
              })),
            }),
          });

          if (!resposta.ok) {
            const erro = await resposta.json().catch(() => null);

            throw new Error(erro?.message ?? `HTTP ${resposta.status}`);
          }

          catalogoEnviado.current = instantaneo;
          setSalvoEm(horaAgora());
        } catch (erro) {
          setErroArmazenamento(
            `Não foi possível salvar no servidor: ${
              erro instanceof Error ? erro.message : "erro desconhecido"
            }`,
          );
        }
      });
    }, 700);

    return () => clearTimeout(temporizador);
  }, [categorias, atributos, catalogoVersao, disparoSalvar]);

  // ===== Sincronização de fornecedores =====
  const fornecedoresPronto = useRef(false);
  const fornecedoresEnviado = useRef("");
  const fornecedoresFila = useRef<Promise<void>>(Promise.resolve());
  const [fornecedoresVersao, setFornecedoresVersao] = useState(0);

  useEffect(() => {
    if (!carregado) return;

    let cancelado = false;

    async function carregarFornecedores() {
      try {
        const resposta = await fetch("/api/v1/suppliers", {
          cache: "no-store",
        });

        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

        const dados = (await resposta.json()) as {
          vazio: boolean;
          fornecedores: Fornecedor[];
        };

        if (cancelado) return;

        if (!dados.vazio) {
          fornecedoresEnviado.current = JSON.stringify(dados.fornecedores);
          setFornecedores(dados.fornecedores);
        }

        fornecedoresPronto.current = true;
        setFornecedoresVersao((atual) => atual + 1);
      } catch {
        if (!cancelado) {
          setErroArmazenamento(
            "Não foi possível carregar os fornecedores do servidor. Usando os dados locais.",
          );
        }
      }
    }

    carregarFornecedores();

    return () => {
      cancelado = true;
    };
  }, [carregado]);

  useEffect(() => {
    if (!fornecedoresPronto.current || !liberarEnvio.current) return;

    const instantaneo = JSON.stringify(fornecedores);

    if (instantaneo === fornecedoresEnviado.current) return;

    const temporizador = setTimeout(() => {
      fornecedoresFila.current = fornecedoresFila.current.then(async () => {
        try {
          const resposta = await fetch("/api/v1/suppliers", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fornecedores }),
          });

          if (!resposta.ok) {
            const erro = await resposta.json().catch(() => null);

            throw new Error(erro?.message ?? `HTTP ${resposta.status}`);
          }

          fornecedoresEnviado.current = instantaneo;
          setSalvoEm(horaAgora());
        } catch (erro) {
          setErroArmazenamento(
            `Não foi possível salvar fornecedores no servidor: ${
              erro instanceof Error ? erro.message : "erro desconhecido"
            }`,
          );
        }
      });
    }, 700);

    return () => clearTimeout(temporizador);
  }, [fornecedores, fornecedoresVersao, disparoSalvar]);

  // ===== Sincronização de produtos e variações =====
  const produtosPronto = useRef(false);
  const produtosEnviado = useRef("");
  const produtosFila = useRef<Promise<void>>(Promise.resolve());
  const [produtosVersao, setProdutosVersao] = useState(0);

  useEffect(() => {
    if (!carregado) return;

    let cancelado = false;

    async function carregarProdutos() {
      try {
        const resposta = await fetch("/api/v1/products", { cache: "no-store" });

        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

        const dados = (await resposta.json()) as {
          vazio: boolean;
          produtos: Produto[];
        };

        if (cancelado) return;

        if (!dados.vazio) {
          produtosEnviado.current = JSON.stringify(dados.produtos);
          setProdutos(dados.produtos);
        }

        produtosPronto.current = true;
        setProdutosVersao((atual) => atual + 1);
      } catch {
        if (!cancelado) {
          setErroArmazenamento(
            "Não foi possível carregar os produtos do servidor. Usando os dados locais.",
          );
        }
      }
    }

    carregarProdutos();

    return () => {
      cancelado = true;
    };
  }, [carregado]);

  useEffect(() => {
    if (!produtosPronto.current || !liberarEnvio.current) return;

    const instantaneo = JSON.stringify(produtos);

    if (instantaneo === produtosEnviado.current) return;

    const temporizador = setTimeout(() => {
      produtosFila.current = produtosFila.current.then(async () => {
        await Promise.allSettled([
          catalogoFila.current,
          fornecedoresFila.current,
          (window as unknown as { __insumosFila?: Promise<void> }).__insumosFila ??
            Promise.resolve(),
        ]);

        try {
          const resposta = await fetch("/api/v1/products", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ produtos }),
          });

          if (!resposta.ok) {
            const erro = await resposta.json().catch(() => null);

            throw new Error(erro?.message ?? `HTTP ${resposta.status}`);
          }

          produtosEnviado.current = instantaneo;
          setSalvoEm(horaAgora());
        } catch (erro) {
          setErroArmazenamento(
            `Não foi possível salvar produtos no servidor: ${
              erro instanceof Error ? erro.message : "erro desconhecido"
            }`,
          );
        }
      });
    }, 1200);

    return () => clearTimeout(temporizador);
  }, [produtos, produtosVersao, disparoSalvar]);

    // ===== Sincronização das configurações da loja =====
  const configPronto = useRef(false);
  const configEnviado = useRef("");
  const configFila = useRef<Promise<void>>(Promise.resolve());
  const [configVersao, setConfigVersao] = useState(0);
  const [loginVersao, setLoginVersao] = useState(0);

  useEffect(() => {
    function aoSalvarLogin() {
      setLoginVersao((atual) => atual + 1);
    }

    window.addEventListener("config-login-salva", aoSalvarLogin);

    return () => window.removeEventListener("config-login-salva", aoSalvarLogin);
  }, []);

  useEffect(() => {
    if (!carregado) return;

    let cancelado = false;

    async function carregarConfiguracoes() {
      try {
        const resposta = await fetch("/api/v1/settings", { cache: "no-store" });

        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

        const dados = (await resposta.json()) as {
          vazio: boolean;
          config: Partial<Configuracoes>;
          login: Record<string, unknown>;
        };

        if (cancelado) return;

        if (!dados.vazio) {
          const mesclada = mesclarConfiguracoes(dados.config);

          configEnviado.current = JSON.stringify({
            config: mesclada,
            login: dados.login,
          });
          setConfig(mesclada);
          localStorage.setItem("beleza-login-v1", JSON.stringify(dados.login));
        }

        configPronto.current = true;
        setConfigVersao((atual) => atual + 1);
      } catch {
        if (!cancelado) {
          setErroArmazenamento(
            "Não foi possível carregar as configurações do servidor. Usando os dados locais.",
          );
        }
      }
    }

    carregarConfiguracoes();

    return () => {
      cancelado = true;
    };
  }, [carregado]);

  // Configurações: cada aba é salva separadamente, em lote, ao clicar em Salvar
  const configAtualRef = useRef(config);
  const [baseConfigVersao, setBaseConfigVersao] = useState(0);
  const [secaoSalvando, setSecaoSalvando] = useState<string | null>(null);
  const [erroSecao, setErroSecao] = useState("");

  useEffect(() => {
    configAtualRef.current = config;
  }, [config]);

  function lerBaseConfig(): { config: Configuracoes; login: Record<string, unknown> } {
    try {
      const bruto = JSON.parse(configEnviado.current || "null");

      if (bruto && bruto.config) {
        return {
          config: mesclarConfiguracoes(bruto.config),
          login: bruto.login ?? {},
        };
      }
    } catch {
      // usa o padrão
    }

    return { config: configuracoesPadrao, login: {} };
  }

  function lerLoginLocal(): Record<string, unknown> {
    try {
      return JSON.parse(localStorage.getItem("beleza-login-v1") ?? "{}");
    } catch {
      return {};
    }
  }

  const secoesConfigSujas = useMemo(() => {
    if (!configPronto.current) return [] as string[];

    const base = lerBaseConfig();
    const lista: string[] = [];

    (["empresa", "comercial", "cupom", "aparencia"] as const).forEach((secao) => {
      if (assinaturaCanonica(config[secao]) !== assinaturaCanonica(base.config[secao])) {
        lista.push(secao);
      }
    });

    if (
      assinaturaCanonica({ ...configLoginPadrao, ...lerLoginLocal() }) !==
      assinaturaCanonica({ ...configLoginPadrao, ...base.login })
    ) {
      lista.push("login");
    }

    return lista;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, configVersao, loginVersao, baseConfigVersao]);

  useEffect(() => {
    function aoSalvarSecao(evento: Event) {
      const secao = String((evento as CustomEvent<string>).detail);

      if (!["empresa", "comercial", "cupom", "aparencia", "login"].includes(secao)) {
        return;
      }

      configFila.current = configFila.current.then(async () => {
        setErroSecao("");
        setSecaoSalvando(secao);

        try {
          const base = lerBaseConfig();
          const configNova = (
            secao === "login"
              ? base.config
              : { ...base.config, [secao]: configAtualRef.current[secao as "empresa"] }
          ) as Configuracoes;
          const loginNovo = secao === "login" ? lerLoginLocal() : base.login;
          const corpo = JSON.stringify({ config: configNova, login: loginNovo });

          const resposta = await fetch("/api/v1/settings", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: corpo,
          });

          if (!resposta.ok) {
            const erro = await resposta.json().catch(() => null);

            throw new Error(erro?.message ?? "HTTP " + resposta.status);
          }

          configEnviado.current = corpo;
          setSalvoEm(horaAgora());
          setBaseConfigVersao((atual) => atual + 1);
        } catch (erro) {
          setErroSecao(
            "Não foi possível salvar: " +
              (erro instanceof Error ? erro.message : "erro desconhecido"),
          );
        } finally {
          setSecaoSalvando(null);
        }
      });
    }

    window.addEventListener("config-salvar-secao", aoSalvarSecao);

    return () => window.removeEventListener("config-salvar-secao", aoSalvarSecao);
  }, []);

  useEffect(() => {
    const detalhe = {
      sujas: secoesConfigSujas,
      salvando: secaoSalvando,
      erro: erroSecao,
    };

    (window as unknown as { __configEstado?: unknown }).__configEstado = detalhe;
    window.dispatchEvent(new CustomEvent("config-estado", { detail: detalhe }));
  }, [secoesConfigSujas, secaoSalvando, erroSecao]);



  // ===== Sincronização de vendas (PDV no servidor) =====
  const chaveVenda = useRef("");
  const vendaEmCurso = useRef(false);

  useEffect(() => {
    chaveVenda.current = "";
  }, [carrinho, desconto, cliente, formaPagamento]);

  async function recarregarProdutosDoServidor() {
    try {
      const resposta = await fetch("/api/v1/products", { cache: "no-store" });

      if (!resposta.ok) return;

      const dados = (await resposta.json()) as { produtos: Produto[] };

      produtosEnviado.current = JSON.stringify(dados.produtos);
      atualizarSnapshotEstoque(dados.produtos);

      const estoqueServidor = new Map(
        dados.produtos.flatMap((item) =>
          item.variacoes.map((variacao) => [variacao.id, variacao.estoque] as const),
        ),
      );

      setProdutos((atuais) =>
        atuais.map((item) => ({
          ...item,
          variacoes: item.variacoes.map((variacao) =>
            estoqueServidor.has(variacao.id)
              ? { ...variacao, estoque: estoqueServidor.get(variacao.id) ?? variacao.estoque }
              : variacao,
          ),
        })),
      );
    } catch {
      // mantém o estoque local; será corrigido no próximo carregamento
    }
  }

  useEffect(() => {
    if (!carregado) return;

    let cancelado = false;

    async function carregarVendas() {
      try {
        const resposta = await fetch("/api/v1/sales", { cache: "no-store" });

        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

        const dados = (await resposta.json()) as {
          cupons: Cupom[];
          vendas: Venda[];
        };

        if (cancelado) return;

        setCupons(dados.cupons);
        setVendas(dados.vendas);
      } catch {
        if (!cancelado) {
          setErroArmazenamento(
            "Não foi possível carregar as vendas do servidor. Usando os dados locais.",
          );
        }
      }
    }

    carregarVendas();

    return () => {
      cancelado = true;
    };
  }, [carregado]);

  // ===== Estoque: ajustes pontuais enviados ao servidor =====
  const estoqueEnviado = useRef<Record<string, number>>({});
  const estoqueFila = useRef<Promise<void>>(Promise.resolve());

  function atualizarSnapshotEstoque(lista: Produto[]) {
    const mapa: Record<string, number> = {};

    lista.forEach((item) => {
      item.variacoes.forEach((variacao) => {
        mapa[variacao.id] = variacao.estoque;
      });
    });

    estoqueEnviado.current = mapa;
  }

  useEffect(() => {
    if (!carregado || !produtosPronto.current) return;

    if (Object.keys(estoqueEnviado.current).length === 0) {
      atualizarSnapshotEstoque(produtos);
      return;
    }

    if (!liberarEnvio.current) return;

    const alteracoes = produtos.flatMap((item) =>
      item.variacoes
        .filter(
          (variacao) =>
            variacao.id in estoqueEnviado.current &&
            estoqueEnviado.current[variacao.id] !== variacao.estoque,
        )
        .map((variacao) => ({
          variant_id: variacao.id,
          stock: variacao.estoque,
        })),
    );

    if (alteracoes.length === 0) return;

    const temporizador = setTimeout(() => {
      estoqueFila.current = estoqueFila.current.then(async () => {
        await Promise.allSettled([produtosFila.current]);

        try {
          const resposta = await fetch("/api/v1/stock", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ items: alteracoes }),
          });

          if (!resposta.ok) {
            const erro = await resposta.json().catch(() => null);

            throw new Error(erro?.message ?? `HTTP ${resposta.status}`);
          }

          alteracoes.forEach((alteracao) => {
            estoqueEnviado.current[alteracao.variant_id] = alteracao.stock;
          });
          setSalvoEm(horaAgora());
        } catch (erro) {
          setErroArmazenamento(
            `Não foi possível ajustar o estoque no servidor: ${
              erro instanceof Error ? erro.message : "erro desconhecido"
            }`,
          );
        }
      });
    }, 900);

    return () => clearTimeout(temporizador);
  }, [produtos, produtosVersao, disparoSalvar]);

  // ===== Salvamento manual (botão Salvar alterações) =====
  const pendencias = useMemo(() => {
    const lista: string[] = [];

    if (produtosPronto.current && produtosMudaram(produtos, produtosEnviado.current)) {
      lista.push("Produtos");
    }

    if (
      catalogoPronto.current &&
      JSON.stringify({
        categorias,
        atributos: atributos.map(({ id, nome, opcoes }) => ({ id, nome, opcoes })),
      }) !== catalogoEnviado.current
    ) {
      lista.push("Categorias");
    }

    if (
      fornecedoresPronto.current &&
      JSON.stringify(fornecedores) !== fornecedoresEnviado.current
    ) {
      lista.push("Fornecedores");
    }

    return lista;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    produtos,
    categorias,
    atributos,
    fornecedores,
    produtosVersao,
    catalogoVersao,
    fornecedoresVersao,
    tickSalvar,
  ]);

  useEffect(() => {
    liberarEnvio.current = false;
  }, [disparoSalvar]);

  useEffect(() => {
    function aoSalvar() {
      setErroArmazenamento("");
      liberarEnvio.current = true;
      setSalvandoTudo(true);
      setDisparoSalvar((atual) => atual + 1);
    }

    window.addEventListener("salvar-alteracoes", aoSalvar);

    return () => window.removeEventListener("salvar-alteracoes", aoSalvar);
  }, []);

  useEffect(() => {
    if (!salvandoTudo) return;

    const intervalo = setInterval(() => setTickSalvar((atual) => atual + 1), 400);
    const limite = setTimeout(() => setSalvandoTudo(false), 30000);

    return () => {
      clearInterval(intervalo);
      clearTimeout(limite);
    };
  }, [salvandoTudo]);

  useEffect(() => {
    if (salvandoTudo && (pendencias.length === 0 || erroArmazenamento)) {
      setSalvandoTudo(false);
    }
  }, [salvandoTudo, pendencias, erroArmazenamento]);

  useEffect(() => {
    const detalhe = { pendencias, salvando: salvandoTudo, erro: erroArmazenamento };

    (window as unknown as { __salvarEstado?: unknown }).__salvarEstado = detalhe;
    window.dispatchEvent(new CustomEvent("salvar-estado", { detail: detalhe }));
  }, [pendencias, salvandoTudo, erroArmazenamento]);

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

  // normalizarIdsProdutos: o servidor exige UUID nos ids de produtos e variações.
  useEffect(() => {
    if (!carregado) return;

    const ehUuid = (valor: string) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        valor,
      );

    setProdutos((atuais) => {
      const precisa = atuais.some(
        (item) => !ehUuid(item.id) || item.variacoes.some((v) => !ehUuid(v.id)),
      );

      if (!precisa) return atuais;

      return atuais.map((item) => ({
        ...item,
        id: ehUuid(item.id) ? item.id : crypto.randomUUID(),
        variacoes: item.variacoes.map((v) =>
          ehUuid(v.id) ? v : { ...v, id: crypto.randomUUID() },
        ),
      }));
    });
  }, [carregado, produtos]);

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

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/customers", { cache: "no-store" })
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((dados) => {
        if (cancelado || !dados) return;

        const lista = Array.isArray(dados)
          ? dados
          : Array.isArray(dados.clientes)
            ? dados.clientes
            : [];

        setClientes(
          lista.map((item: { id: string; nome?: string; name?: string; telefone?: string; phone?: string }) => ({
            id: item.id,
            nome: item.nome ?? item.name ?? "",
            telefone: item.telefone ?? item.phone ?? "",
          })),
        );
      })
      .catch(() => null);

    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/pricing/promotions", { cache: "no-store" })
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((dados) => {
        if (!cancelado && Array.isArray(dados?.promocoes)) {
          setPromocoesVitrine(dados.promocoes);
        }
      })
      .catch(() => null);

    return () => {
      cancelado = true;
    };
  }, []);

  function promocaoDoProduto(produtoId: string) {
    return promocoesVitrine.find((item) => item.produto_id === produtoId) ?? null;
  }

  function precoComPromocao(
    produtoItem: Produto,
    modalidade: Modalidade,
  ): { preco: number; original: number; promo: { nome: string } | null } {
    const base = precoProduto(produtoItem, modalidade);
    const candidatas = promocoesVitrine.filter((item) => item.produto_id === produtoItem.id);

    let melhorPromocao: (typeof candidatas)[number] | null = null;
    let melhorPreco = base;

    candidatas.forEach((promo) => {
      const preco =
        promo.tipo === "percentual"
          ? Number((base * (1 - promo.valor / 100)).toFixed(2))
          : Number(promo.valor.toFixed(2));

      if (preco >= promo.preco_minimo && preco < melhorPreco) {
        melhorPreco = preco;
        melhorPromocao = promo;
      }
    });

    if (!melhorPromocao || melhorPreco >= base) {
      return { preco: base, original: base, promo: null };
    }

    return { preco: melhorPreco, original: base, promo: melhorPromocao };
  }

  useEffect(() => {
    if (carrinho.length === 0) {
      setCotacao(null);
      return;
    }

    let cancelado = false;

    async function cotar() {
      try {
        const resposta = await fetch("/api/v1/pricing/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: carrinho.map((item) => ({
              variant_id: item.varianteId,
              modality: item.modalidade,
              quantity: item.quantidade,
            })),
          }),
        });

        if (!resposta.ok) return;

        const dados = await resposta.json();

        if (!cancelado) {
          setCotacao({
            subtotal: Number(dados.subtotal ?? 0),
            economia: Number(dados.economia ?? 0),
            temPromocao: Boolean(dados.temPromocao),
          });
        }
      } catch {
        // mantém o cálculo local
      }
    }

    cotar();

    return () => {
      cancelado = true;
    };
  }, [carrinho]);

  const subtotalLocal = useMemo(
    () =>
      carrinho.reduce(
        (soma, item) => soma + item.quantidade * item.precoPraticado,
        0,
      ),
    [carrinho],
  );

  const subtotalCarrinho = cotacao ? cotacao.subtotal : subtotalLocal;
  const promocaoAtiva = Boolean(cotacao?.temPromocao);
  const economiaPromocao = cotacao?.economia ?? 0;
  const descontoAplicado = promocaoAtiva
    ? 0
    : Math.min(desconto, subtotalCarrinho * (config.comercial.descontoMaximo / 100));
  const descontoFuncionarioPct = Math.min(Math.max(descontoFuncionario, 0), 100);
  const descontoFuncionarioValor = Number(
    Math.min(
      (subtotalCarrinho * descontoFuncionarioPct) / 100,
      Math.max(subtotalCarrinho - descontoAplicado, 0),
    ).toFixed(2),
  );
  const totalCarrinho = Math.max(subtotalCarrinho - descontoAplicado - descontoFuncionarioValor, 0);

  const inicioPeriodo = useMemo(() => {
    if (!hoje) return "";
    if (periodo === "hoje") return hoje;
    if (periodo === "7d") return somarDias(hoje, -6);
    if (periodo === "mes") return `${hoje.slice(0, 7)}-01`;

    return "";
  }, [hoje, periodo]);

  const indicadores = useMemo(() => {
    const vendasPeriodo = inicioPeriodo
      ? vendas.filter((venda) => venda.data >= inicioPeriodo)
      : vendas;

    const faturamentoMes = mesAtual
      ? vendas
          .filter((venda) => venda.data.startsWith(mesAtual))
          .reduce(
            (soma, venda) => soma + venda.quantidade * venda.precoPraticado,
            0,
          )
      : 0;

    let faturamento = 0;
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

    vendasPeriodo.forEach((venda) => {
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
      .filter((item) => item.quantidade !== 0 || Math.abs(item.faturamento) > 0.004)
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
      if (item.ehKit) return;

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

    const cuponsNoPeriodo = new Set(vendasPeriodo.filter((venda) => venda.quantidade > 0).map((venda) => venda.cupomId))
      .size;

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
      totalVendas: cuponsNoPeriodo,
      ticketMedio: cuponsNoPeriodo > 0 ? faturamento / cuponsNoPeriodo : 0,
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
    inicioPeriodo,
  ]);

  const acaoVazia =
    produtos.length === 0
      ? {
          rotulo: "Cadastrar primeiro produto",
          aoClicar: () => setAba("produtos"),
        }
      : { rotulo: "Ir para o PDV", aoClicar: () => setAba("pdv") };

  const descricaoPeriodo =
    periodo === "tudo" || !inicioPeriodo
      ? "Todas as vendas registradas"
      : periodo === "hoje"
        ? `Vendas de hoje (${formatarDataCurta(hoje)})`
        : `Vendas de ${formatarDataCurta(inicioPeriodo)} a ${formatarDataCurta(hoje)}`;

  function marcarSalvo() {
    setSalvoEm(horaAgora());
  }

  const produtosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return produtos.filter((item) => {
      if (filtroCategoria === "__promocoes") {
        if (!promocaoDoProduto(item.id)) return false;
      } else if (filtroCategoria && item.categoriaId !== filtroCategoria) {
        return false;
      }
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
        if (chave === "fornecedor") {
        proximo.fornecedorId = "";
        proximo.fornecedores = [];
      }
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

  async function excluirProduto(id: string) {
    const nomeProduto = produtos.find((item) => item.id === id)?.nome;

    if (
      !(await confirmarDialogo(
        `Excluir o produto "${nomeProduto ?? ""}"? Essa ação não pode ser desfeita.`,
      ))
    ) {
      return;
    }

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

  function renomearCategoria(id: string, nome: string) {
    const limpo = nome.trim();

    if (!limpo) return "Informe o nome da categoria.";

    const repetida = categorias.some(
      (item) => item.id !== id && item.nome.trim().toLowerCase() === limpo.toLowerCase(),
    );

    if (repetida) return "Já existe uma categoria com este nome.";

    setCategorias((atual) =>
      atual.map((item) => (item.id === id ? { ...item, nome: limpo } : item)),
    );

    return "";
  }

  function renomearSubcategoria(categoriaId: string, subId: string, nome: string) {
    const limpo = nome.trim();

    if (!limpo) return "Informe o nome da subcategoria.";

    const categoria = categorias.find((item) => item.id === categoriaId);
    const repetida = (categoria?.subcategorias ?? []).some(
      (sub) => sub.id !== subId && sub.nome.trim().toLowerCase() === limpo.toLowerCase(),
    );

    if (repetida) return "Já existe uma subcategoria com este nome nesta categoria.";

    setCategorias((atual) =>
      atual.map((item) =>
        item.id === categoriaId
          ? {
              ...item,
              subcategorias: item.subcategorias.map((sub) =>
                sub.id === subId ? { ...sub, nome: limpo } : sub,
              ),
            }
          : item,
      ),
    );

    return "";
  }

  function alterarImagemCategoria(id: string, imagem: string) {
    setCategorias((atual) =>
      atual.map((item) => (item.id === id ? { ...item, imagem } : item)),
    );
  }

  async function excluirCategoria(id: string) {
    const categoria = categorias.find((item) => item.id === id);
    const usados = produtos.filter((item) => item.categoriaId === id).length;

    if (
      !(await confirmarDialogo(
        `Excluir a categoria "${categoria?.nome ?? ""}" e suas ${
          categoria?.subcategorias.length ?? 0
        } subcategoria(s)?${
          usados > 0 ? ` ${usados} produto(s) ficarão sem categoria.` : ""
        }`,
      ))
    ) {
      return;
    }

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

  async function excluirSubcategoria(categoriaId: string, subId: string) {
    const nomeSub = categorias
      .find((item) => item.id === categoriaId)
      ?.subcategorias.find((sub) => sub.id === subId)?.nome;

    if (!(await confirmarDialogo(`Excluir a subcategoria "${nomeSub ?? ""}"?`))) return;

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

  async function excluirAtributo(id: string) {
    if (atributosBase.some((item) => item.id === id)) return;

    const nomeAtributo = atributos.find((item) => item.id === id)?.nome;

    if (
      !(await confirmarDialogo(
        `Excluir o atributo "${nomeAtributo ?? ""}" e todas as opções dele?`,
      ))
    ) {
      return;
    }

    setAtributos((atual) => atual.filter((item) => item.id !== id));
  }

  function adicionarOpcao(atributoId: string) {
    // opções em lote: separa por vírgula, ponto e vírgula ou quebra de linha
    const novas = (novaOpcao[atributoId] ?? "")
      .split(/[,;\n]/)
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => item.charAt(0).toUpperCase() + item.slice(1));

    if (novas.length === 0) return;

    setAtributos((atual) =>
      atual.map((item) => {
        if (item.id !== atributoId) return item;

        const existentes = new Set(item.opcoes.map((opcao) => opcao.toLowerCase()));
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

  async function excluirFornecedor(id: string) {
    const nomeForn = fornecedores.find((item) => item.id === id)?.nome;

    if (
      !(await confirmarDialogo(
        `Excluir o fornecedor "${nomeForn ?? ""}"? Os produtos dele ficarão sem fornecedor.`,
      ))
    ) {
      return;
    }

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

    leitor.onload = async () => {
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
          !(await confirmarDialogo(
            "Importar este backup vai substituir todos os dados atuais. Continuar?",
          ))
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

  async function apagarDados() {
    if (
      !(await confirmarDialogo(
        "Apagar produtos, vendas, cupons e fornecedores? Esta ação não pode ser desfeita. Exporte um backup antes.",
      ))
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

  async function consultarCashback() {
    if (!cliente.trim()) {
      setErroPdv("Informe o cliente para consultar o cashback.");
      return;
    }

    setConsultandoCashback(true);
    setErroPdv("");

    try {
      const resposta = await fetch(
        "/api/v1/customers/cashback?nome=" + encodeURIComponent(cliente.trim()),
        { cache: "no-store" },
      );
      const dados = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        throw new Error(dados?.message ?? "Não foi possível consultar o cashback.");
      }

      const saldo = Number(dados?.saldo ?? 0);

      setCashbackDisponivel(saldo);

      if (saldo <= 0) {
        setUsarCashback(false);
        setCashbackValor(0);
        setErroPdv("Este cliente não tem cashback disponível.");
        return;
      }

      setUsarCashback(true);
      setCashbackValor(Number(Math.min(saldo, totalCarrinho).toFixed(2)));
    } catch (erro) {
      setErroPdv(
        erro instanceof Error ? erro.message : "Não foi possível consultar o cashback.",
      );
    } finally {
      setConsultandoCashback(false);
    }
  }

  async function finalizarVenda() {
    setErroPdv("");

    if (vendaEmCurso.current) return;

    if (carrinho.length === 0) {
      setErroPdv("Adicione ao menos um item ao carrinho.");
      return;
    }

    if (config.comercial.exigirCliente && !cliente.trim()) {
      setErroPdv("Informe o nome do cliente para finalizar a venda.");
      return;
    }

    if (promocaoAtiva && usarCashback) {
      setErroPdv("Cashback não pode ser usado junto com promoção.");
      return;
    }

    const cashbackAplicado = usarCashback
      ? Number(Math.min(cashbackValor, cashbackDisponivel, totalCarrinho).toFixed(2))
      : 0;
    const restantePagamento = Number((totalCarrinho - cashbackAplicado).toFixed(2));

    if (cashbackAplicado > 0 && cashbackAplicado > cashbackDisponivel + 0.001) {
      setErroPdv("Saldo de cashback insuficiente.");
      return;
    }

    if (cortesia) {
      if (funcionarioDesconto || descontoFuncionarioValor > 0) {
        setErroPdv('Uso interno não pode ser combinado com desconto de funcionário.');
        return;
      }

      if (!motivoCortesia.trim() || !autorizacaoCortesia) {
        setErroPdv('Autorize o uso interno com motivo e senha do administrador.');
        return;
      }
    }

    if (descontoFuncionarioValor > 0) {
      if (!funcionarioDesconto || !autorizacaoFuncionario) {
        setErroPdv('Autorize o desconto de funcionário antes de finalizar.');
        return;
      }

      if (promocaoAtiva) {
        setErroPdv('Desconto de funcionário não pode ser usado com promoção.');
        return;
      }
    }

    const itens = carrinho.flatMap((item) => {
      const produtoItem = produtos.find((p) => p.id === item.produtoId);
      const variacaoItem = produtoItem?.variacoes.find(
        (v) => v.id === item.varianteId,
      );

      if (!produtoItem || !variacaoItem) return [];

      const valores: Record<string, string> = {};

      todosAtributos.forEach((atributo) => {
        const valorAtributo = (variacaoItem.valores[atributo.id] ?? "").trim();

        if (produtoItem.camposAtivos[atributo.id] && valorAtributo) {
          valores[atributo.id] = valorAtributo;
        }
      });

      const precoCatalogo = precoProduto(produtoItem, item.modalidade);

      return [
        {
          variant_id: variacaoItem.id,
          modality: item.modalidade,
          quantity: item.quantidade,
          ...(Math.abs(item.precoPraticado - precoCatalogo) > 0.001
            ? { unit_price: item.precoPraticado }
            : {}),
          rotulo: rotuloVariacao(produtoItem, variacaoItem, todosAtributos),
          valores,
        },
      ];
    });

    if (itens.length === 0) {
      setErroPdv("Os itens do carrinho não existem mais. Remova-os e tente de novo.");
      return;
    }

    if (!chaveVenda.current) chaveVenda.current = gerarId();

    vendaEmCurso.current = true;

    try {
      const resposta = await fetch("/api/v1/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: chaveVenda.current,
        sellerUserId: vendedorId || null,
          customerName: cliente.trim() || null,
          discount: Number((cortesia ? subtotalCarrinho : descontoAplicado).toFixed(2)),
          courtesy: cortesia,
          courtesyReason: cortesia ? motivoCortesia.trim() : null,
          employeeDiscount: descontoFuncionarioValor,
          employeeDiscountPct: Number(descontoFuncionarioPct.toFixed(2)),
          employeeUserId: funcionarioDesconto?.membroId ?? null,
          employeeName: funcionarioDesconto?.nome ?? null,
          employeeRole: funcionarioDesconto?.papel ?? null,
          adminEmail: autorizacaoFuncionario?.email ?? null,
          adminSenha: autorizacaoFuncionario?.senha ?? null,
          items: itens,
          payments:
            cashbackAplicado > 0
              ? [
                  { method: "Cashback", amount: cashbackAplicado },
                  ...(restantePagamento > 0
                    ? [{ method: cortesia ? 'Cortesia' : formaPagamento, amount: restantePagamento }]
                    : []),
                ]
              : [{ method: formaPagamento, amount: cortesia ? 0 : Number(totalCarrinho.toFixed(2)) }],
        }),
      });

      const dados = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        throw new Error(dados?.message ?? `HTTP ${resposta.status}`);
      }

      const novoCupom = dados.cupom as Cupom;
      const novasVendas = dados.vendas as Venda[];

      setVendas((atual) => [
        ...novasVendas,
        ...atual.filter((item) => item.cupomId !== novoCupom.id),
      ]);
      setCupons((atual) => [
        novoCupom,
        ...atual.filter((item) => item.id !== novoCupom.id),
      ]);

      await recarregarProdutosDoServidor();

      setAvisoCupom(null);
      setCupomAberto(novoCupom);
      setCarrinho([]);
      setCliente("");
      setDesconto(0);
      setDescontoFuncionario(0);
      setFuncionarioDesconto(null);
      setCortesia(false);
      setMotivoCortesia('');
      setAutorizacaoCortesia(null);
      setAutorizacaoFuncionario(null);
      setUsarCashback(false);
      setCashbackValor(0);
      setCashbackDisponivel(0);
      setFormaPagamento(config.comercial.formaPagamentoPadrao);
        setPagamentos([]);
        setVendedorId("");
      chaveVenda.current = "";
    } catch (erro) {
      setErroPdv(
        erro instanceof Error
          ? erro.message
          : "Não foi possível finalizar a venda.",
      );
    } finally {
      vendaEmCurso.current = false;
    }
  }

  async function excluirCupom(cupomId: string) {
    if (
      !(await confirmarDialogo(
        "Cancelar este cupom? Os itens voltam ao estoque e a venda sai do dashboard.",
      ))
    ) {
      return;
    }

    try {
      const resposta = await fetch(`/api/v1/sales/${cupomId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Cancelado pelo usuário" }),
      });

      const dados = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        throw new Error(dados?.message ?? `HTTP ${resposta.status}`);
      }

      setCupons((atual) => atual.filter((item) => item.id !== cupomId));
      setVendas((atual) => atual.filter((item) => item.cupomId !== cupomId));

      await recarregarProdutosDoServidor();
    } catch (erro) {
      void avisarDialogo(
        `Não foi possível cancelar o cupom: ${
          erro instanceof Error ? erro.message : "erro desconhecido"
        }`,
      );
    }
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

  return {
    produtos,
    setProdutos,
    vendas,
    setVendas,
    cupons,
    setCupons,
    categorias,
    setCategorias,
    fornecedores,
    setFornecedores,
    fornecedorForm,
    setFornecedorForm,
    erroFornecedor,
    setErroFornecedor,
    buscaFornecedor,
    setBuscaFornecedor,
    config,
    setConfig,
    secaoConfig,
    setSecaoConfig,
    mensagemDados,
    setMensagemDados,
    modoCaixa,
    setModoCaixa,
    confirmandoSaida,
    setConfirmandoSaida,
    senhaSaida,
    setSenhaSaida,
    erroSaida,
    setErroSaida,
    verificandoSenha,
    setVerificandoSenha,
    mesAtual,
    setMesAtual,
    hoje,
    setHoje,
    periodo,
    setPeriodo,
    salvoEm,
    setSalvoEm,
    gravouUmaVez,
    atributos,
    setAtributos,
    carregado,
    setCarregado,
    erroArmazenamento,
    setErroArmazenamento,
    aba,
    setAba,
    produto,
    setProduto,
    erroProduto,
    setErroProduto,
    modalidadeAnalise,
    setModalidadeAnalise,
    novaCategoria,
    setNovaCategoria,
    rascunhoSub,
    setRascunhoSub,
    novoAtributo,
    setNovoAtributo,
    novaOpcao,
    setNovaOpcao,
    busca,
    setBusca,
    filtroCategoria,
    setFiltroCategoria,
    filtroSub,
    setFiltroSub,
    itemPdv,
    setItemPdv,
    carrinho,
    setCarrinho,
    cliente,
    setCliente,
    clientes,
    formaPagamento,
    setFormaPagamento,
    pagamentos,
    setPagamentos,
    vendedorId,
    setVendedorId,
    desconto,
    setDesconto,
    descontoFuncionario,
    setDescontoFuncionario,
    descontoFuncionarioValor,
    funcionarioDesconto,
    setFuncionarioDesconto,
    autorizacaoFuncionario,
    setAutorizacaoFuncionario,
    cortesia,
    setCortesia,
    motivoCortesia,
    setMotivoCortesia,
    autorizacaoCortesia,
    setAutorizacaoCortesia,
    cashbackDisponivel,
    promocaoAtiva,
    economiaPromocao,
    promocaoDoProduto,
    precoComPromocao,
    usarCashback,
    setUsarCashback,
    cashbackValor,
    setCashbackValor,
    consultandoCashback,
    consultarCashback,
    erroPdv,
    setErroPdv,
    cupomAberto,
    setCupomAberto,
    copiandoImagem,
    setCopiandoImagem,
    avisoCupom,
    setAvisoCupom,
    todosAtributos,
    varejoAtivo,
    atacadoAtivo,
    modalidadesAtivas,
    estiloTema,
    custoUnitario,
    analiseVarejo,
    analiseAtacado,
    analiseSelecionada,
    categoriaDoProduto,
    fornecedorDoProduto,
    ativo,
    nomeFornecedor,
    imagemFornecedor,
    codigoFornecedor,
    nomeCategoria,
    imagemCategoria,
    nomeSubcategoria,
    imagemSubcategoria,
    imagemDoProduto,
    subtotalCarrinho,
    descontoAplicado,
    totalCarrinho,
    inicioPeriodo,
    indicadores,
    acaoVazia,
    descricaoPeriodo,
    marcarSalvo,
    produtosFiltrados,
    categoriaFiltro,
    produtoPdv,
    variacaoPdv,
    alternarCampo,
    atualizarVariacao,
    atualizarValorVariacao,
    alterarQuantidadeVariacao,
    adicionarVariacao,
    removerVariacao,
    novoProduto,
    salvarProduto,
    editarProduto,
    excluirProduto,
    aplicarPrecoSugerido,
    adicionarCategoria,
    alterarImagemCategoria,
    renomearCategoria,
    renomearSubcategoria,
    excluirCategoria,
    adicionarSubcategoria,
    alterarImagemSubcategoria,
    excluirSubcategoria,
    adicionarAtributo,
    excluirAtributo,
    adicionarOpcao,
    excluirOpcao,
    salvarFornecedor,
    editarFornecedor,
    excluirFornecedor,
    atualizarConfig,
    campoEmpresa,
    alternarModalidadeVenda,
    alternarFormaPagamento,
    corAtual,
    definirCor,
    restaurarCor,
    aplicarEscala,
    restaurarFamilia,
    aplicarPreset,
    exportarBackup,
    importarBackup,
    apagarDados,
    campoFornecedor,
    pedirTelaCheia,
    entrarModoCaixa,
    abrirSaidaModoCaixa,
    confirmarSaidaModoCaixa,
    selecionarProdutoPdv,
    adicionarAoCarrinho,
    removerDoCarrinho,
    finalizarVenda,
    excluirCupom,
    abrirCupom,
    fecharCupom,
    copiarImagemCupom,
  };
}

export type Dados = ReturnType<typeof useLogicaDados>;

const DadosContext = createContext<Dados | null>(null);

export function DadosProvider({ children }: { children: ReactNode }) {
  const valor = useLogicaDados();

  return (
    <DadosContext.Provider value={valor}>{children}</DadosContext.Provider>
  );
}

export function useDados(): Dados {
  const contexto = useContext(DadosContext);

  if (!contexto) {
    throw new Error("useDados precisa estar dentro de DadosProvider.");
  }

  return contexto;
}
