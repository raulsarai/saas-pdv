"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { classeInput } from "../../../lib/dominio";
import { ImagemUpload } from "../../../components/ui";
import EtiquetaPlano from "../../../components/EtiquetaPlano";
import { usePlano } from "../../../lib/usePlano";

type Configuracao = {
  enabled: boolean;
  publicSlug: string | null;
  title: string;
  subtitle: string;
  footerText: string;
  layout: "grid" | "list";
  columns: number;
  primaryColor: string;
  accentColor: string;
  showLogo: boolean;
  showSearch: boolean;
  showCategoryFilter: boolean;
  showSubcategoryFilter: boolean;
  showImages: boolean;
  showPrices: boolean;
  priceMode: "retail" | "wholesale";
  showVariants: boolean;
  stockDisplay: "hidden" | "status" | "quantity";
  showInactive: boolean;
  showOutOfStock: boolean;
  sortBy: "name" | "price_asc" | "price_desc" | "newest";
  whatsappEnabled: boolean;
  whatsapp: string;
  whatsappMessage: string;
  paused: boolean;
  pausedMessage: string;
  howToBuy: string;
  ordersEnabled: boolean;
  reservationHours: number;
  logoMode: "none" | "store" | "custom";
  logoUrl: string;
  whatsappIncludePrice: boolean;
  whatsappIncludeOptions: boolean;
  whatsappIncludeImage: boolean;
  whatsappIncludeLink: boolean;
};

const secao = "min-w-0 rounded-3xl bg-white p-6 shadow-sm";
const rotuloCampo = "grid gap-1 text-sm font-medium text-slate-700";
const caixa = "flex items-start gap-2 rounded-2xl border border-slate-200 p-3 text-sm text-slate-700";

const bloqueioInterno =
  "[&_label]:cursor-not-allowed [&_label]:opacity-60 [&_input:disabled]:cursor-not-allowed [&_input:disabled]:opacity-60";

function gerarSlug(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 40);
}

export default function ConfiguracoesCatalogo() {
  const { permite } = usePlano();
  const atacadoLiberado = permite("pdv.atacado");
  const pedidosLiberado = permite("catalogo.pedidos");
  const whatsappLiberado = permite("catalogo.whatsapp");
  const [form, setForm] = useState<Configuracao | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [novo, setNovo] = useState(false);
  const [lojaLogo, setLojaLogo] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/catalogo/settings", { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível carregar as configurações.");
        if (cancelado) return;

        setLojaLogo(typeof corpo.lojaLogo === "string" ? corpo.lojaLogo : "");

        if (corpo.configurado) {
          setForm(corpo.settings as Configuracao);
        } else {
          setNovo(true);
          setForm({
            ...(corpo.settings as Configuracao),
            enabled: true,
            publicSlug: corpo.sugestao?.slug ?? null,
            title: corpo.sugestao?.nome ?? "",
          });
        }
      })
      .catch((falha) => {
        if (!cancelado) setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
      });

    return () => {
      cancelado = true;
    };
  }, []);

  if (!form) {
    return (
      <div className={secao}>
        {erro ? (
          <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p>
        ) : (
          <p className="text-sm text-slate-500">Carregando…</p>
        )}
      </div>
    );
  }

  const dados = form;
  const logoPreview = dados.logoMode === "custom" ? dados.logoUrl : dados.logoMode === "store" ? lojaLogo : "";

  function alterar<K extends keyof Configuracao>(chave: K, valor: Configuracao[K]) {
    setMensagem("");
    setForm((atual) => (atual ? { ...atual, [chave]: valor } : atual));
  }

  async function salvar() {
    setErro("");
    setMensagem("");
    setSalvando(true);

    try {
      const resposta = await fetch("/api/v1/catalogo/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...dados, publicSlug: dados.publicSlug ? dados.publicSlug : null }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível salvar.");

      setNovo(false);
      setMensagem("Configurações do catálogo salvas.");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  const marcar = (chave: keyof Configuracao, rotulo: string, ajuda?: string) => (
    <label className={caixa}>
      <input
        type="checkbox"
        checked={dados[chave] === true}
        onChange={(evento) => alterar(chave, evento.target.checked as never)}
        className="mt-0.5 h-4 w-4 accent-purple-600"
      />
      <span>
        <span className="font-medium">{rotulo}</span>
        {ajuda ? <span className="block text-xs text-slate-500">{ajuda}</span> : null}
      </span>
    </label>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Catálogo online</h1>
          <p className="text-xs text-slate-500">Vitrine pública dos seus produtos para o cliente consultar.</p>
        </div>
        <Link href="/configuracoes" className="text-sm font-semibold text-slate-500 hover:text-slate-800">
          ← Voltar às configurações
        </Link>
      </div>

      {erro ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}
      {mensagem ? <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{mensagem}</p> : null}

      {novo ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
          Seu catálogo ainda não foi publicado. Revise o endereço abaixo e clique em Salvar catálogo para colocá-lo no ar.
        </p>
      ) : null}

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Publicação</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={rotuloCampo}>
            Endereço do catálogo
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-sm text-slate-500">/catalogo/</span>
              <input
                value={dados.publicSlug ?? ""}
                onChange={(evento) => alterar("publicSlug", gerarSlug(evento.target.value) || null)}
                className={classeInput}
                placeholder="minha-loja"
              />
            </div>
          </label>
          <label className="flex items-center gap-2 pt-6 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={dados.enabled}
              onChange={(evento) => alterar("enabled", evento.target.checked)}
              className="h-4 w-4 accent-purple-600"
            />
            Catálogo ativo (visível para qualquer pessoa com o link)
          </label>

          {dados.enabled && dados.publicSlug ? (
            <div className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900 sm:col-span-2">
              <p className="font-semibold">Seu catálogo está no ar (depois de salvar):</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="rounded-lg bg-white px-3 py-2 text-xs">
                  {typeof window !== "undefined" ? window.location.origin : ""}/catalogo/{dados.publicSlug}
                </code>
                <a
                  href={`/catalogo/${dados.publicSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  Abrir catálogo
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/catalogo/${dados.publicSlug}`);
                    setMensagem("Link copiado.");
                  }}
                  className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Copiar link
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Quais produtos aparecem</h2>
        <p className="mt-1 text-xs text-slate-500">
          Os dois controles abaixo definem a vitrine. Com tudo desmarcado, só aparecem produtos ativos e com estoque.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {marcar("showOutOfStock", "Mostrar produtos sem estoque", "Aparecem com a etiqueta Esgotado e sem botão de pedido.")}
          {marcar("showInactive", "Mostrar produtos inativos", "Aparecem com a etiqueta Indisponível. Produtos arquivados no PDV são os inativos.")}
        </div>
      </section>

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Aparência</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={rotuloCampo}>
            Título
            <input value={dados.title} onChange={(evento) => alterar("title", evento.target.value)} className={classeInput} placeholder="Nome da loja, se ficar vazio" />
          </label>
          <label className={rotuloCampo}>
            Subtítulo
            <input value={dados.subtitle} onChange={(evento) => alterar("subtitle", evento.target.value)} className={classeInput} placeholder="Ex.: Preços e disponibilidade em tempo real" />
          </label>
          <label className={rotuloCampo + " sm:col-span-2"}>
            Texto do rodapé
            <input value={dados.footerText} onChange={(evento) => alterar("footerText", evento.target.value)} className={classeInput} placeholder="Ex.: Atendemos de segunda a sábado, das 9h às 18h" />
          </label>
          <label className={rotuloCampo}>
            Cor principal
            <input type="color" value={dados.primaryColor} onChange={(evento) => alterar("primaryColor", evento.target.value)} className="h-10 w-20 cursor-pointer rounded-lg border border-slate-300 bg-white p-1" />
          </label>
          <label className={rotuloCampo}>
            Cor de destaque
            <input type="color" value={dados.accentColor} onChange={(evento) => alterar("accentColor", evento.target.value)} className="h-10 w-20 cursor-pointer rounded-lg border border-slate-300 bg-white p-1" />
          </label>
          <label className={rotuloCampo}>
            Layout
            <select value={dados.layout} onChange={(evento) => alterar("layout", evento.target.value as Configuracao["layout"])} className={classeInput}>
              <option value="grid">Grade de cartões</option>
              <option value="list">Lista</option>
            </select>
          </label>
          <label className={rotuloCampo}>
            Colunas (na grade, em telas grandes)
            <select value={dados.columns} onChange={(evento) => alterar("columns", Number(evento.target.value))} className={classeInput} disabled={dados.layout === "list"}>
              {[2, 3, 4].map((valor) => (
                <option key={valor} value={valor}>
                  {valor} colunas
                </option>
              ))}
            </select>
          </label>
          <label className={rotuloCampo}>
            Ordenar por
            <select value={dados.sortBy} onChange={(evento) => alterar("sortBy", evento.target.value as Configuracao["sortBy"])} className={classeInput}>
              <option value="name">Nome (A a Z)</option>
              <option value="price_asc">Menor preço</option>
              <option value="price_desc">Maior preço</option>
              <option value="newest">Mais recentes</option>
            </select>
          </label>
        </div>

        <div className="mt-5 rounded-2xl border border-slate-200 p-4">
          <p className="text-sm font-semibold text-slate-800">Logo do catálogo</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {(
              [
                ["store", "Usar a logo cadastrada", "A logo da empresa, em Configurações → Empresa."],
                ["custom", "Enviar outra imagem", "Uma imagem só para o catálogo."],
                ["none", "Não mostrar logo", ""],
              ] as const
            ).map(([valor, rotulo, ajuda]) => (
              <label key={valor} className={caixa}>
                <input
                  type="radio"
                  name="logoMode"
                  checked={dados.logoMode === valor}
                  onChange={() => alterar("logoMode", valor)}
                  className="mt-0.5 h-4 w-4 accent-purple-600"
                />
                <span>
                  <span className="font-medium">{rotulo}</span>
                  {ajuda ? <span className="block text-xs text-slate-500">{ajuda}</span> : null}
                </span>
              </label>
            ))}
          </div>

          {dados.logoMode === "store" ? (
            lojaLogo ? (
              <div className="mt-3 flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={lojaLogo} alt="Logo cadastrada" className="h-16 w-16 rounded-xl border border-slate-200 bg-white object-contain p-1" />
                <p className="text-xs text-slate-500">Esta é a logo cadastrada da empresa.</p>
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Ainda não há logo cadastrada. Cadastre em Configurações → Empresa ou envie outra imagem.
              </p>
            )
          ) : null}

          {dados.logoMode === "custom" ? (
            <div className="mt-3">
              <ImagemUpload recorte valor={dados.logoUrl} aoAlterar={(imagem) => alterar("logoUrl", imagem)} tamanho="h-24 w-24" />
              <p className="mt-2 text-xs text-slate-500">Imagem quadrada funciona melhor. Máximo de 2 MB.</p>
            </div>
          ) : null}
        </div>

        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
          <div className="px-4 py-5 text-white" style={{ background: `linear-gradient(135deg, ${dados.primaryColor}, ${dados.accentColor})` }}>
            <div className="flex items-center gap-3">
              {logoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoPreview} alt="" className="h-10 w-10 rounded-xl bg-white object-cover p-0.5" />
              ) : null}
              <div>
                <p className="text-lg font-bold">{dados.title || "Nome da sua loja"}</p>
                <p className="text-xs text-white/90">{dados.subtitle || "Seu subtítulo aparece aqui"}</p>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between bg-white px-4 py-3 text-sm">
            <span className="font-semibold text-slate-800">Produto de exemplo</span>
            <span className="font-bold" style={{ color: dados.primaryColor }}>
              R$ 49,90
            </span>
          </div>
        </div>
      </section>

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Informações exibidas</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {marcar("showImages", "Imagens dos produtos")}
          {marcar("showSearch", "Campo de busca")}
          {marcar("showCategoryFilter", "Filtro por categoria")}
          {marcar("showSubcategoryFilter", "Filtro por subcategoria", "Aparece depois que o cliente escolhe uma categoria.")}
          {marcar("showVariants", "Variações do produto", "Tamanho, cor e outras opções, com a disponibilidade de cada uma.")}
          {marcar("showPrices", "Preços")}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {atacadoLiberado ? (
            <label className={rotuloCampo}>
            Preço exibido
            <select value={dados.priceMode} onChange={(evento) => alterar("priceMode", evento.target.value as Configuracao["priceMode"])} className={classeInput} disabled={!dados.showPrices}>
              <option value="retail">Varejo</option>
              <option value="wholesale">Atacado</option>
            </select>
          </label>
          ) : null}
          <label className={rotuloCampo}>
            Disponibilidade
            <select value={dados.stockDisplay} onChange={(evento) => alterar("stockDisplay", evento.target.value as Configuracao["stockDisplay"])} className={classeInput}>
              <option value="hidden">Não mostrar</option>
              <option value="status">Etiqueta (disponível, últimas unidades)</option>
              <option value="quantity">Etiqueta com quantidade em estoque</option>
            </select>
          </label>
        </div>
        <p className="mt-3 text-xs text-slate-500">Custo, margem e fornecedor nunca aparecem no catálogo público.</p>
      </section>

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Situação da loja e como comprar</h2>
        <div className="mt-4 grid gap-3">
          {!pedidosLiberado ? (
            <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <EtiquetaPlano recurso="catalogo.pedidos" />
              Pedidos online e reserva de estoque
            </p>
          ) : null}
          <fieldset
            disabled={!pedidosLiberado}
            className={"contents " + (pedidosLiberado ? "" : bloqueioInterno)}
          >
            {marcar("ordersEnabled", "Receber pedidos online (carrinho)", "O cliente monta o pedido e envia pelo catálogo. Os pedidos aparecem em Vendas → Pedidos do catálogo.")}
          <label className={rotuloCampo}>
            Horas de reserva do estoque (0 = sem prazo)
            <input
              type="number"
              min={0}
              max={720}
              value={dados.reservationHours ?? 24}
              onChange={(evento) => alterar("reservationHours", Math.max(0, Math.min(720, Math.floor(Number(evento.target.value) || 0))) as never)}
              className={classeInput}
              disabled={!dados.ordersEnabled}
            />
            <span className="text-xs font-normal text-slate-500">
              Enquanto o pedido estiver em aberto e dentro do prazo, o estoque fica separado e não aparece para outros clientes nem para venda direta.
            </span>
          </label>
          </fieldset>
          {marcar("paused", "Catálogo em pausa", "Mostra um aviso no topo e esconde os botões de pedido. Os produtos continuam visíveis.")}
          <label className={rotuloCampo}>
            Mensagem de pausa
            <input value={dados.pausedMessage} onChange={(evento) => alterar("pausedMessage", evento.target.value)} className={classeInput} disabled={!dados.paused} />
          </label>
          <label className={rotuloCampo}>
            Como comprar
            <textarea
              rows={3}
              value={dados.howToBuy}
              onChange={(evento) => alterar("howToBuy", evento.target.value)}
              className={classeInput}
              placeholder="Ex.: Escolha o produto, toque em Pedir pelo WhatsApp e combine o pagamento por Pix ou cartão."
            />
          </label>
        </div>
      </section>

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Pedido pelo WhatsApp <EtiquetaPlano recurso="catalogo.whatsapp" className="ml-2 align-middle" /></h2>
        <fieldset
          disabled={!whatsappLiberado}
          className={"min-w-0 border-0 p-0 " + (whatsappLiberado ? "" : bloqueioInterno)}
        >
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
            {marcar("whatsappIncludePrice", "Enviar o preço do produto")}
            {marcar("whatsappIncludeOptions", "Enviar opção e quantidade escolhidas", "O cliente escolhe antes de pedir.")}
            {marcar("whatsappIncludeLink", "Enviar o link do produto no catálogo", "O WhatsApp mostra a foto e o nome do produto na prévia do link.")}
            {marcar("whatsappIncludeImage", "Enviar também o link direto da foto", "Use se desligar o link do produto.")}
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700 sm:col-span-2">
            <input type="checkbox" checked={dados.whatsappEnabled} onChange={(evento) => alterar("whatsappEnabled", evento.target.checked)} className="h-4 w-4 accent-purple-600" />
            Mostrar botão &quot;Pedir pelo WhatsApp&quot; em cada produto
          </label>
          <label className={rotuloCampo}>
            WhatsApp com DDD
            <input value={dados.whatsapp} onChange={(evento) => alterar("whatsapp", evento.target.value)} className={classeInput} placeholder="(11) 99999-9999" inputMode="tel" />
          </label>
          <label className={rotuloCampo}>
            Mensagem inicial
            <input value={dados.whatsappMessage} onChange={(evento) => alterar("whatsappMessage", evento.target.value)} className={classeInput} />
          </label>
        </div>
        </fieldset>
      </section>

      <div className="flex justify-end">
        <button type="button" disabled={salvando} onClick={salvar} className="rounded-xl bg-purple-600 px-6 py-3 font-semibold text-white hover:bg-purple-700 disabled:opacity-50">
          {salvando ? "Salvando…" : "Salvar catálogo"}
        </button>
      </div>
    </div>
  );
}
