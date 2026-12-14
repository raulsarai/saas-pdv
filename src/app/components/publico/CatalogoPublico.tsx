"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Situacao = "disponivel" | "ultimas" | "esgotado" | "inativo";

type Item = {
  id: string;
  categoriaId: string | null;
  subcategoriaId: string | null;
  nome: string;
  imagem: string;
  imagens: string[];
  preco: number;
  situacao: Situacao;
  estoque: number | null;
  variacoes: { id: string; rotulo: string; disponivel: boolean; estoque: number | null }[];
};

type Props = {
  loja: { nome: string; logo: string };
  config: {
    titulo: string;
    subtitulo: string;
    rodape: string;
    layout: "grid" | "list";
    colunas: number;
    corPrimaria: string;
    corDestaque: string;
    mostrarLogo: boolean;
    mostrarBusca: boolean;
    mostrarFiltroCategoria: boolean;
    mostrarFiltroSubcategoria: boolean;
    mostrarImagens: boolean;
    mostrarPrecos: boolean;
    mostrarEstoque: boolean;
    whatsapp: string;
    mensagemWhatsapp: string;
    pausado: boolean;
    mensagemPausa: string;
    comoComprar: string;
    zapPreco: boolean;
    zapOpcoes: boolean;
    zapImagem: boolean;
    zapLink: boolean;
    pedidosAtivos: boolean;
    mostrarVariacoes: boolean;
  };
  categorias: { id: string; name: string }[];
  subcategorias: { id: string; categoriaId: string; name: string }[];
  itens: Item[];
};

const colunasGrade: Record<number, string> = {
  2: "grid-cols-2",
  3: "grid-cols-2 md:grid-cols-3",
  4: "grid-cols-2 md:grid-cols-3 lg:grid-cols-4",
};

const brl = (valor: number) => valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const semAcento = (texto: string) =>
  texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

function rotuloSituacao(item: Item) {
  if (item.situacao === "esgotado") return { texto: "Esgotado", classe: "bg-slate-200 text-slate-600" };
  if (item.situacao === "inativo") return { texto: "Indisponível", classe: "bg-slate-200 text-slate-600" };
  if (item.situacao === "ultimas") return { texto: "Últimas unidades", classe: "bg-amber-100 text-amber-800" };

  return { texto: "Disponível", classe: "bg-emerald-100 text-emerald-800" };
}

type LinhaPedido = { itemId: string; variacaoId: string; quantidade: number };
type LinhaResolvida = LinhaPedido & { item: Item; variacao: Item["variacoes"][number] };

function Carrossel({ imagens, nome }: { imagens: string[]; nome: string }) {
  const trilho = useRef<HTMLDivElement>(null);
  const [indice, setIndice] = useState(0);

  function ir(destino: number) {
    const elemento = trilho.current;

    if (!elemento) return;

    const alvo = Math.max(0, Math.min(imagens.length - 1, destino));

    elemento.scrollTo({ left: alvo * elemento.clientWidth, behavior: "smooth" });
  }

  const seta =
    "absolute top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-2xl text-slate-700 shadow disabled:opacity-30 md:flex";

  return (
    <div className="relative" role="group" aria-roledescription="carrossel" aria-label={`Fotos de ${nome}`}>
      <div
        ref={trilho}
        tabIndex={0}
        onScroll={(evento) => {
          const elemento = evento.currentTarget;

          setIndice(Math.round(elemento.scrollLeft / Math.max(1, elemento.clientWidth)));
        }}
        onKeyDown={(evento) => {
          if (evento.key === "ArrowRight") {
            evento.preventDefault();
            ir(indice + 1);
          }

          if (evento.key === "ArrowLeft") {
            evento.preventDefault();
            ir(indice - 1);
          }
        }}
        className="flex aspect-square w-full snap-x snap-mandatory overflow-x-auto bg-slate-100 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {imagens.map((src, posicao) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${posicao}-${src}`}
            src={src}
            alt={`${nome} - foto ${posicao + 1} de ${imagens.length}`}
            width={800}
            height={800}
            loading={posicao === 0 ? "eager" : "lazy"}
            decoding="async"
            className="h-full w-full shrink-0 basis-full snap-center object-cover"
          />
        ))}
      </div>

      {imagens.length > 1 ? (
        <>
          <button type="button" onClick={() => ir(indice - 1)} disabled={indice === 0} aria-label="Foto anterior" className={seta + " left-2"}>
            ‹
          </button>
          <button type="button" onClick={() => ir(indice + 1)} disabled={indice === imagens.length - 1} aria-label="Próxima foto" className={seta + " right-2"}>
            ›
          </button>
          <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">
            {indice + 1}/{imagens.length}
          </span>
          <div className="absolute inset-x-0 bottom-1 flex justify-center">
            {imagens.map((_, posicao) => (
              <button
                key={posicao}
                type="button"
                onClick={() => ir(posicao)}
                aria-label={`Ir para a foto ${posicao + 1}`}
                aria-current={posicao === indice}
                className="flex h-6 w-6 items-center justify-center"
              >
                <span className={"h-2 w-2 rounded-full transition " + (posicao === indice ? "bg-white shadow ring-1 ring-black/20" : "bg-white/60")} />
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

export default function CatalogoPublico({ loja, config, categorias, subcategorias, itens }: Props) {
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [subcategoria, setSubcategoria] = useState("");
  const [aberto, setAberto] = useState<Item | null>(null);
  const [selecionada, setSelecionada] = useState("");
  const [quantidade, setQuantidade] = useState(1);
  const [linhas, setLinhas] = useState<LinhaPedido[]>([]);
  const [carrinhoPronto, setCarrinhoPronto] = useState(false);
  const [carrinhoAberto, setCarrinhoAberto] = useState(false);
  const [avisoPedido, setAvisoPedido] = useState("");
  const [cliente, setCliente] = useState({ nome: "", telefone: "", observacao: "", entrega: "pickup" as "pickup" | "delivery", site: "" });
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState("");
  const [pedidoEnviado, setPedidoEnviado] = useState<{ numero: number; total: number; resumo: string } | null>(null);

  useEffect(() => {
    if (!aberto && !carrinhoAberto && !pedidoEnviado) return;

    const anterior = document.body.style.overflow;
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        setAberto(null);
        window.history.replaceState(null, "", window.location.pathname);
      }
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", tecla);

    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener("keydown", tecla);
    };
  }, [aberto, carrinhoAberto, pedidoEnviado]);

  function abrir(item: Item) {
    setSelecionada(item.variacoes.length === 1 && item.variacoes[0].disponivel ? item.variacoes[0].id : "");
    setQuantidade(1);
    setAvisoPedido("");
    setAberto(item);
    window.history.replaceState(null, "", `${window.location.pathname}?produto=${item.id}`);
  }

  function fechar() {
    setAberto(null);
    window.history.replaceState(null, "", window.location.pathname);
  }

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("produto");
    const achado = id ? itens.find((item) => item.id === id) : undefined;

    if (achado) setAberto(achado);
  }, [itens]);

  const filtrados = useMemo(() => {
    const termo = semAcento(busca.trim());

    return itens.filter(
      (item) =>
        (!categoria || item.categoriaId === categoria) &&
        (!subcategoria || item.subcategoriaId === subcategoria) &&
        (!termo || semAcento(item.nome).includes(termo)),
    );
  }, [itens, busca, categoria, subcategoria]);

  const subsVisiveis =
    config.mostrarFiltroSubcategoria && categoria ? subcategorias.filter((item) => item.categoriaId === categoria) : [];

  const titulo = config.titulo || loja.nome;
  const lista = config.layout === "list";
  const comWhatsapp = Boolean(config.whatsapp) && !config.pausado;

  function linkWhatsapp(mensagem: string) {
    const numero = config.whatsapp.length <= 11 ? `55${config.whatsapp}` : config.whatsapp;

    return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem.trim())}`;
  }

  function mensagemProduto(item: Item) {
    const linhas = [config.mensagemWhatsapp.trim() || "Olá! Tenho interesse neste produto:", "", `*Produto:* ${item.nome}`];

    if (config.zapOpcoes) {
      const escolhida = item.variacoes.find((variacao) => variacao.id === selecionada);

      if (escolhida && escolhida.rotulo !== "Padrão") linhas.push(`*Opção:* ${escolhida.rotulo}`);

      linhas.push(`*Quantidade:* ${quantidade}`);
    }

    if (config.zapPreco && config.mostrarPrecos && item.preco > 0) linhas.push(`*Preço unitário:* ${brl(item.preco)}`);

    if (config.zapLink && typeof window !== "undefined") {
      linhas.push(`*Ver no catálogo:* ${window.location.origin}${window.location.pathname}?produto=${item.id}`);
    }

    if (config.zapImagem && item.imagens[0]?.startsWith("http")) linhas.push(`*Foto:* ${item.imagens[0]}`);

    return linhas.join("\n");
  }

  const chaveCarrinho = () => `catalogo-pedido:${window.location.pathname.split("/")[2] ?? ""}`;

  useEffect(() => {
    try {
      const salvo = JSON.parse(localStorage.getItem(chaveCarrinho()) ?? "null");

      if (Array.isArray(salvo?.linhas)) setLinhas(salvo.linhas as LinhaPedido[]);

      if (salvo?.cliente) {
        setCliente((atual) => ({ ...atual, nome: salvo.cliente.nome ?? "", telefone: salvo.cliente.telefone ?? "" }));
      }
    } catch {
      // começa com o pedido vazio
    }

    setCarrinhoPronto(true);
  }, []);

  useEffect(() => {
    if (!carrinhoPronto) return;

    try {
      localStorage.setItem(chaveCarrinho(), JSON.stringify({ linhas, cliente: { nome: cliente.nome, telefone: cliente.telefone } }));
    } catch {
      // armazenamento indisponível
    }
  }, [carrinhoPronto, linhas, cliente.nome, cliente.telefone]);

  const linhasResolvidas = linhas
    .map((linha) => {
      const item = itens.find((candidato) => candidato.id === linha.itemId);
      const variacao = item?.variacoes.find((candidata) => candidata.id === linha.variacaoId);

      return item && variacao ? { ...linha, item, variacao } : null;
    })
    .filter((linha): linha is LinhaResolvida => linha !== null);

  const totalUnidadesPedido = linhasResolvidas.reduce((soma, linha) => soma + linha.quantidade, 0);
  const totalPedido = linhasResolvidas.reduce((soma, linha) => soma + linha.item.preco * linha.quantidade, 0);

  function adicionarAoPedido() {
    if (!aberto) return;

    const variacao =
      aberto.variacoes.length === 1 ? aberto.variacoes[0] : aberto.variacoes.find((candidata) => candidata.id === selecionada);

    if (!variacao) {
      setAvisoPedido("Escolha uma opção antes de adicionar.");
      return;
    }

    if (!variacao.disponivel) {
      setAvisoPedido("Esta opção está indisponível.");
      return;
    }

    setLinhas((atual) => {
      const posicao = atual.findIndex((linha) => linha.variacaoId === variacao.id);

      if (posicao >= 0) {
        return atual.map((linha, indice) =>
          indice === posicao ? { ...linha, quantidade: Math.min(99, linha.quantidade + quantidade) } : linha,
        );
      }

      return [...atual, { itemId: aberto.id, variacaoId: variacao.id, quantidade }];
    });

    setAvisoPedido("");
    fechar();
  }

  function alterarLinha(variacaoId: string, nova: number) {
    setLinhas((atual) =>
      nova <= 0
        ? atual.filter((linha) => linha.variacaoId !== variacaoId)
        : atual.map((linha) => (linha.variacaoId === variacaoId ? { ...linha, quantidade: Math.min(99, nova) } : linha)),
    );
  }

  function fecharCarrinho() {
    setCarrinhoAberto(false);
    setPedidoEnviado(null);
    setErroEnvio("");
  }

  async function enviarPedido(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErroEnvio("");

    if (linhasResolvidas.length === 0) return;

    setEnviando(true);

    try {
      const slug = window.location.pathname.split("/")[2] ?? "";
      const resposta = await fetch(`/api/public/catalogo/${slug}/pedido`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: cliente.nome,
          customerPhone: cliente.telefone,
          notes: cliente.observacao,
          fulfillment: cliente.entrega,
          items: linhasResolvidas.map((linha) => ({ variantId: linha.variacaoId, quantity: linha.quantidade })),
          website: cliente.site,
        }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível enviar o pedido.");

      const resumo = linhasResolvidas
        .map(
          (linha) =>
            `• ${linha.quantidade}x ${linha.item.nome}${linha.variacao.rotulo !== "Padrão" ? ` (${linha.variacao.rotulo})` : ""}`,
        )
        .join("\n");

      setPedidoEnviado({ numero: corpo.numero, total: Number(corpo.total) || 0, resumo });
      setLinhas([]);
      setCarrinhoAberto(false);
    } catch (falha) {
      setErroEnvio(falha instanceof Error ? falha.message : "Não foi possível enviar o pedido.");
    } finally {
      setEnviando(false);
    }
  }

  const mensagemPedido = pedidoEnviado
    ? `Olá! Acabei de fazer o pedido nº ${pedidoEnviado.numero} pelo catálogo.\n${pedidoEnviado.resumo}${
        config.mostrarPrecos && pedidoEnviado.total > 0 ? `\nTotal: ${brl(pedidoEnviado.total)}` : ""
      }`
    : "";

  const precisaEscolher = (item: Item) =>
    temVariacoes(item) && !item.variacoes.some((variacao) => variacao.id === selecionada && variacao.disponivel);

  const indisponivel = (item: Item) => item.situacao === "esgotado" || item.situacao === "inativo";
  const temVariacoes = (item: Item) =>
    item.variacoes.length > 1 || (item.variacoes.length === 1 && item.variacoes[0].rotulo !== "Padrão");

  return (
    <main className="min-h-screen bg-slate-50 pb-24 text-slate-900">
      <header
        className="px-4 py-5 text-white sm:py-8"
        style={{ background: `linear-gradient(135deg, ${config.corPrimaria}, ${config.corDestaque})` }}
      >
        <div className="mx-auto flex max-w-6xl items-center gap-3 sm:gap-4">
          {config.mostrarLogo && loja.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={loja.logo}
              alt={loja.nome}
              width={64}
              height={64}
              className="h-12 w-12 shrink-0 rounded-2xl bg-white object-cover p-1 sm:h-16 sm:w-16"
            />
          ) : null}
          <div className="min-w-0">
            <h1 className="text-xl font-bold leading-tight sm:text-3xl">{titulo}</h1>
            {config.subtitulo ? <p className="mt-0.5 text-sm text-white/90">{config.subtitulo}</p> : null}
          </div>
        </div>
      </header>

      {config.pausado ? (
        <div role="status" className="bg-amber-100 px-4 py-3 text-center text-sm font-medium text-amber-900">
          {config.mensagemPausa}
        </div>
      ) : null}

      <div className="mx-auto max-w-6xl px-4">
        {config.mostrarBusca || (config.mostrarFiltroCategoria && categorias.length > 0) ? (
          <div className="sticky top-0 z-20 -mx-4 space-y-2 bg-slate-50/95 px-4 py-3 backdrop-blur">
            {config.mostrarBusca ? (
              <input
                type="search"
                value={busca}
                onChange={(evento) => setBusca(evento.target.value)}
                placeholder="Buscar produto"
                aria-label="Buscar produto"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-base outline-none focus:border-slate-500"
              />
            ) : null}

            {config.mostrarFiltroCategoria && categorias.length > 0 ? (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
                {[{ id: "", name: "Todos" }, ...categorias].map((item) => (
                  <button
                    key={item.id || "todos"}
                    type="button"
                    onClick={() => {
                      setCategoria(item.id);
                      setSubcategoria("");
                    }}
                    className="min-h-[40px] shrink-0 rounded-full px-4 text-sm font-semibold transition"
                    style={
                      categoria === item.id
                        ? { backgroundColor: config.corPrimaria, color: "#fff" }
                        : { backgroundColor: "#fff", color: "#334155", border: "1px solid #cbd5e1" }
                    }
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            ) : null}

            {subsVisiveis.length > 0 ? (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
                {[{ id: "", name: "Todas" }, ...subsVisiveis].map((item) => (
                  <button
                    key={item.id || "todas"}
                    type="button"
                    onClick={() => setSubcategoria(item.id)}
                    aria-pressed={subcategoria === item.id}
                    className="min-h-[36px] shrink-0 rounded-full px-3 text-xs font-semibold transition"
                    style={
                      subcategoria === item.id
                        ? { backgroundColor: config.corDestaque, color: "#fff" }
                        : { backgroundColor: "#e2e8f0", color: "#475569" }
                    }
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <section className="py-3">
          {filtrados.length === 0 ? (
            <p className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500 shadow-sm">Nenhum produto encontrado.</p>
          ) : (
            <ul className={lista ? "grid gap-2.5" : `grid gap-3 sm:gap-4 ${colunasGrade[config.colunas] ?? colunasGrade[3]}`}>
              {filtrados.map((item) => {
                const situacao = rotuloSituacao(item);
                const apagado = indisponivel(item);

                const primeira = item.imagens[0] ?? "";
                const extras = item.imagens.length - 1;

                const imagem = config.mostrarImagens ? (
                  primeira ? (
                    <span className={"relative block " + (lista ? "h-20 w-20 shrink-0" : "w-full")}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={primeira}
                        alt={item.nome}
                        width={400}
                        height={400}
                        loading="lazy"
                        decoding="async"
                        className={lista ? "h-20 w-20 rounded-xl object-cover" : "aspect-square w-full object-cover"}
                      />
                      {extras > 0 ? (
                        <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                          {item.imagens.length} fotos
                        </span>
                      ) : null}
                    </span>
                  ) : (
                    <div
                      className={
                        "flex items-center justify-center bg-slate-100 text-3xl font-bold text-slate-400 " +
                        (lista ? "h-20 w-20 shrink-0 rounded-xl" : "aspect-square w-full")
                      }
                    >
                      {item.nome.slice(0, 1).toUpperCase()}
                    </div>
                  )
                ) : null;

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => abrir(item)}
                      className={
                        "w-full overflow-hidden rounded-2xl bg-white text-left shadow-sm transition active:scale-[0.98] " +
                        (lista ? "flex items-center gap-3 p-2.5" : "flex h-full flex-col") +
                        (apagado ? " opacity-70" : "")
                      }
                    >
                      {imagem}
                      <span className={"flex min-w-0 flex-1 flex-col gap-1.5 " + (lista ? "" : "p-3")}>
                        <span className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">{item.nome}</span>
                        {config.mostrarPrecos && item.preco > 0 ? (
                          <span className="text-base font-bold" style={{ color: config.corPrimaria }}>
                            {brl(item.preco)}
                          </span>
                        ) : null}
                        {config.mostrarEstoque || apagado ? (
                          <span className={"w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold " + situacao.classe}>
                            {situacao.texto}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {config.comoComprar ? (
          <section className="mt-6 rounded-2xl bg-white p-4 text-sm shadow-sm">
            <h2 className="font-semibold text-slate-900">Como comprar</h2>
            <p className="mt-1 whitespace-pre-line text-slate-600">{config.comoComprar}</p>
          </section>
        ) : null}

        <footer className="pb-6 pt-6 text-center text-xs text-slate-500">
          {config.rodape ? <p className="mb-1 whitespace-pre-line">{config.rodape}</p> : null}
          <p>{loja.nome}</p>
        </footer>
      </div>

      {comWhatsapp && !aberto && !carrinhoAberto && !pedidoEnviado ? (
        <a
          href={linkWhatsapp(config.mensagemWhatsapp.replace(/[:\s]+$/, "") || "Olá!")}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Falar pelo WhatsApp"
          className="fixed right-4 z-30 flex min-h-[48px] items-center gap-2 rounded-full px-5 text-sm font-semibold text-white shadow-lg"
          style={{ bottom: `calc(${linhasResolvidas.length > 0 ? "5rem" : "1rem"} + env(safe-area-inset-bottom))`, backgroundColor: "#16a34a" }}
        >
          WhatsApp
        </a>
      ) : null}

      {aberto ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={aberto.nome}>
          <button type="button" aria-label="Fechar" onClick={fechar} className="absolute inset-0 bg-black/50" />
          <div className="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:max-w-lg sm:rounded-3xl">
            <button
              type="button"
              onClick={fechar}
              aria-label="Fechar"
              className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-xl text-slate-700 shadow"
            >
              ×
            </button>

            <div className="overflow-y-auto">
              {config.mostrarImagens ? (
                aberto.imagens.length > 0 ? (
                  <Carrossel key={aberto.id} imagens={aberto.imagens} nome={aberto.nome} />
                ) : (
                  <div className="flex aspect-video w-full items-center justify-center bg-slate-100 text-5xl font-bold text-slate-400">
                    {aberto.nome.slice(0, 1).toUpperCase()}
                  </div>
                )
              ) : null}

              <div className="space-y-3 p-5">
                <h2 className="text-lg font-bold leading-snug">{aberto.nome}</h2>

                {config.mostrarPrecos && aberto.preco > 0 ? (
                  <p className="text-2xl font-bold" style={{ color: config.corPrimaria }}>
                    {brl(aberto.preco)}
                  </p>
                ) : null}

                {config.mostrarEstoque || indisponivel(aberto) ? (
                  <p>
                    <span className={"inline-block rounded-full px-2.5 py-1 text-xs font-semibold " + rotuloSituacao(aberto).classe}>
                      {rotuloSituacao(aberto).texto}
                      {config.mostrarEstoque && aberto.estoque !== null && !indisponivel(aberto) ? ` · ${aberto.estoque} un.` : ""}
                    </span>
                  </p>
                ) : null}

                {temVariacoes(aberto) && (config.mostrarVariacoes || config.pedidosAtivos) ? (
                  <div>
                    <p className="mb-1.5 text-sm font-medium text-slate-700">Opções</p>
                    <div className="flex flex-wrap gap-2">
                      {aberto.variacoes.map((variacao) => {
                        const marcada = selecionada === variacao.id;

                        return (
                          <button
                            key={variacao.id}
                            type="button"
                            disabled={!variacao.disponivel}
                            aria-pressed={marcada}
                            onClick={() => setSelecionada(marcada ? "" : variacao.id)}
                            className={
                              "min-h-[40px] rounded-lg border px-3 text-sm transition " +
                              (variacao.disponivel
                                ? "border-slate-300 text-slate-700"
                                : "cursor-not-allowed border-slate-200 text-slate-400 line-through")
                            }
                            style={marcada ? { backgroundColor: config.corPrimaria, borderColor: config.corPrimaria, color: "#fff" } : undefined}
                          >
                            {variacao.rotulo}
                            {variacao.estoque !== null && variacao.disponivel ? ` (${variacao.estoque})` : ""}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {(config.pedidosAtivos || (comWhatsapp && config.zapOpcoes)) && !indisponivel(aberto) ? (
                  <div className="flex items-center gap-3">
                    <p className="text-sm font-medium text-slate-700">Quantidade</p>
                    <div className="flex items-center rounded-xl border border-slate-300">
                      <button type="button" aria-label="Diminuir quantidade" onClick={() => setQuantidade((atual) => Math.max(1, atual - 1))} className="h-11 w-11 text-xl">
                        −
                      </button>
                      <span className="min-w-8 text-center font-semibold">{quantidade}</span>
                      <button type="button" aria-label="Aumentar quantidade" onClick={() => setQuantidade((atual) => Math.min(99, atual + 1))} className="h-11 w-11 text-xl">
                        +
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            {!indisponivel(aberto) && (config.pedidosAtivos || comWhatsapp) ? (
              <div className="space-y-2 border-t border-slate-200 bg-white p-3" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
                {avisoPedido ? (
                  <p role="alert" className="text-sm font-medium text-rose-600">
                    {avisoPedido}
                  </p>
                ) : null}

                {config.pedidosAtivos ? (
                  <button
                    type="button"
                    onClick={adicionarAoPedido}
                    disabled={precisaEscolher(aberto)}
                    className="flex min-h-[48px] w-full items-center justify-center rounded-xl text-base font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-40"
                    style={{ backgroundColor: config.corPrimaria }}
                  >
                    {precisaEscolher(aberto) ? "Escolha uma opção" : "Adicionar ao pedido"}
                  </button>
                ) : null}

                {comWhatsapp ? (
                  <a
                    href={linkWhatsapp(mensagemProduto(aberto))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={
                      "flex w-full items-center justify-center rounded-xl font-semibold " +
                      (config.pedidosAtivos ? "min-h-[44px] border border-slate-300 text-sm text-slate-700" : "min-h-[48px] text-base text-white")
                    }
                    style={config.pedidosAtivos ? undefined : { backgroundColor: config.corPrimaria }}
                  >
                    {config.pedidosAtivos ? "Tirar dúvida no WhatsApp" : "Pedir pelo WhatsApp"}
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {config.pedidosAtivos && linhasResolvidas.length > 0 && !aberto && !carrinhoAberto && !pedidoEnviado ? (
        <div className="fixed inset-x-0 bottom-0 z-30 p-3" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
          <button
            type="button"
            onClick={() => setCarrinhoAberto(true)}
            className="mx-auto flex min-h-[52px] w-full max-w-lg items-center justify-between rounded-2xl px-5 text-base font-semibold text-white shadow-xl"
            style={{ backgroundColor: config.corPrimaria }}
          >
            <span>Ver meu pedido ({totalUnidadesPedido})</span>
            {config.mostrarPrecos && totalPedido > 0 ? <span>{brl(totalPedido)}</span> : null}
          </button>
        </div>
      ) : null}

      {carrinhoAberto || pedidoEnviado ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Meu pedido">
          <button type="button" aria-label="Fechar" onClick={fecharCarrinho} className="absolute inset-0 bg-black/50" />
          <div className="relative flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:max-w-lg sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <h2 className="text-lg font-bold">{pedidoEnviado ? "Pedido enviado" : "Meu pedido"}</h2>
              <button
                type="button"
                onClick={fecharCarrinho}
                aria-label="Fechar"
                className="flex h-11 w-11 items-center justify-center rounded-full text-xl text-slate-600 hover:bg-slate-100"
              >
                ×
              </button>
            </div>

            {pedidoEnviado ? (
              <div className="space-y-4 overflow-y-auto p-5 text-center">
                <div
                  className="mx-auto flex h-14 w-14 items-center justify-center rounded-full text-3xl text-white"
                  style={{ backgroundColor: config.corPrimaria }}
                >
                  ✓
                </div>
                <h3 className="text-xl font-bold">Pedido nº {pedidoEnviado.numero}</h3>
                <p className="text-sm text-slate-600">
                  A loja recebeu o seu pedido e vai entrar em contato pelo WhatsApp que você informou para combinar o pagamento.
                </p>
                {comWhatsapp ? (
                  <a
                    href={linkWhatsapp(mensagemPedido)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[48px] w-full items-center justify-center rounded-xl text-base font-semibold text-white"
                    style={{ backgroundColor: config.corPrimaria }}
                  >
                    Avisar a loja no WhatsApp
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={fecharCarrinho}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
                >
                  Continuar vendo o catálogo
                </button>
              </div>
            ) : (
              <form onSubmit={enviarPedido} className="flex min-h-0 flex-1 flex-col">
                <div className="space-y-4 overflow-y-auto p-5">
                  <ul className="divide-y divide-slate-100">
                    {linhasResolvidas.map((linha) => (
                      <li key={linha.variacaoId} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0 text-sm">
                          <p className="font-semibold leading-snug">{linha.item.nome}</p>
                          {linha.variacao.rotulo !== "Padrão" ? <p className="text-xs text-slate-500">{linha.variacao.rotulo}</p> : null}
                          {config.mostrarPrecos && linha.item.preco > 0 ? (
                            <p className="text-xs font-medium" style={{ color: config.corPrimaria }}>
                              {brl(linha.item.preco * linha.quantidade)}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center rounded-xl border border-slate-300">
                          <button type="button" aria-label="Diminuir quantidade" onClick={() => alterarLinha(linha.variacaoId, linha.quantidade - 1)} className="h-11 w-10 text-xl">
                            {linha.quantidade === 1 ? "×" : "−"}
                          </button>
                          <span className="min-w-7 text-center text-sm font-semibold">{linha.quantidade}</span>
                          <button type="button" aria-label="Aumentar quantidade" onClick={() => alterarLinha(linha.variacaoId, linha.quantidade + 1)} className="h-11 w-10 text-xl">
                            +
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {config.mostrarPrecos && totalPedido > 0 ? (
                    <p className="text-right text-base font-bold">Total {brl(totalPedido)}</p>
                  ) : null}

                  <div className="grid gap-3">
                    <label className="grid gap-1 text-sm font-medium text-slate-700">
                      Seu nome
                      <input
                        required
                        value={cliente.nome}
                        onChange={(evento) => setCliente((atual) => ({ ...atual, nome: evento.target.value }))}
                        autoComplete="name"
                        className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                      />
                    </label>
                    <label className="grid gap-1 text-sm font-medium text-slate-700">
                      WhatsApp com DDD
                      <input
                        required
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="(11) 99999-9999"
                        value={cliente.telefone}
                        onChange={(evento) => setCliente((atual) => ({ ...atual, telefone: evento.target.value }))}
                        className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                      />
                    </label>
                    <label className="grid gap-1 text-sm font-medium text-slate-700">
                      Como prefere receber
                      <select
                        value={cliente.entrega}
                        onChange={(evento) => setCliente((atual) => ({ ...atual, entrega: evento.target.value as "pickup" | "delivery" }))}
                        className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
                      >
                        <option value="pickup">Retirar na loja</option>
                        <option value="delivery">Receber (combinar entrega)</option>
                      </select>
                    </label>
                    <label className="grid gap-1 text-sm font-medium text-slate-700">
                      Observações (opcional)
                      <textarea
                        rows={2}
                        value={cliente.observacao}
                        onChange={(evento) => setCliente((atual) => ({ ...atual, observacao: evento.target.value }))}
                        className="rounded-xl border border-slate-300 px-3 py-2 text-base"
                      />
                    </label>
                    <input
                      type="text"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      aria-hidden="true"
                      value={cliente.site}
                      onChange={(evento) => setCliente((atual) => ({ ...atual, site: evento.target.value }))}
                      className="absolute -left-[9999px] h-0 w-0 opacity-0"
                    />
                  </div>

                  {erroEnvio ? (
                    <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                      {erroEnvio}
                    </p>
                  ) : null}
                </div>

                <div className="border-t border-slate-200 p-3" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
                  <button
                    type="submit"
                    disabled={enviando || linhasResolvidas.length === 0}
                    className="flex min-h-[48px] w-full items-center justify-center rounded-xl text-base font-semibold text-white disabled:opacity-50"
                    style={{ backgroundColor: config.corPrimaria }}
                  >
                    {enviando ? "Enviando…" : "Enviar pedido"}
                  </button>
                  <p className="mt-2 text-center text-[11px] text-slate-500">O pagamento é combinado com a loja depois do envio.</p>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </main>
  );
}
