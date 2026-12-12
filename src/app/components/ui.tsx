"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Atributo, Cupom, ItemBarra, brl, classeInput, lerImagem, Configuracoes } from "../lib/dominio";
import EditorRecorte from "./EditorRecorte";

export function Campo({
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

export function Caixa({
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

export function Miniatura({
  src,
  nome,
  className = "h-10 w-10",
  encaixe = "cover",
}: {
  src: string;
  nome: string;
  className?: string;
  encaixe?: "cover" | "contain";
}) {
  const arredondado = className.includes("rounded") ? "" : "rounded-lg";

  if (src) {
    return (
      <img
        src={src}
        alt={nome}
        className={`${className} ${arredondado} shrink-0 ${
          encaixe === "contain" ? "bg-white object-contain" : "object-cover"
        }`}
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

function lerComoDataUrl(arquivo: File) {
  return new Promise<string>((resolve, reject) => {
    const leitor = new FileReader();

    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error("Falha na leitura"));
    leitor.readAsDataURL(arquivo);
  });
}

export function ImagemUpload({
  valor,
  aoAlterar,
  desabilitado = false,
  tamanho = "h-20 w-20",
  compacto = false,
  recorte = false,
  proporcao = 1,
}: {
  valor: string;
  aoAlterar: (valor: string) => void;
  desabilitado?: boolean;
  tamanho?: string;
  compacto?: boolean;
  recorte?: boolean;
  proporcao?: number;
}) {
  const [erro, setErro] = useState("");
  const [editor, setEditor] = useState<string | null>(null);

  const modal = editor ? (
    <EditorRecorte
      origem={editor}
      proporcao={proporcao}
      aoCancelar={() => setEditor(null)}
      aoConfirmar={(imagem) => {
        aoAlterar(imagem);
        setEditor(null);
      }}
    />
  ) : null;

  async function selecionar(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";

    if (!arquivo) return;

    try {
      setErro("");
      if (recorte) setEditor(await lerComoDataUrl(arquivo));
      else aoAlterar(await lerImagem(arquivo));
    } catch {
      setErro("Imagem inválida.");
    }
  }

  if (compacto) {
    return (
      <div
        className={`group relative shrink-0 ${tamanho} ${
          desabilitado ? "opacity-50" : ""
        }`}
      >
        <label
          title={valor ? "Trocar imagem" : "Enviar imagem"}
          className={`flex h-full w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 ${
            desabilitado
              ? "cursor-not-allowed"
              : "cursor-pointer hover:border-purple-400"
          }`}
        >
          {valor ? (
            <img src={valor} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="px-1 text-center text-[10px] text-slate-400">
              + Imagem
            </span>
          )}
          <input
            type="file"
            accept="image/*"
            disabled={desabilitado}
            onChange={selecionar}
            className="hidden"
          />
        </label>

        {valor && !desabilitado && recorte ? (
          <button
            type="button"
            title="Ajustar enquadramento"
            aria-label="Ajustar enquadramento"
            onClick={() => setEditor(valor)}
            className="absolute -left-1.5 -top-1.5 hidden h-5 w-5 items-center justify-center rounded-full bg-white text-[10px] font-bold text-purple-700 shadow ring-1 ring-slate-200 group-hover:flex"
          >
            ✎
          </button>
        ) : null}

        {valor && !desabilitado ? (
          <button
            type="button"
            title="Remover imagem"
            aria-label="Remover imagem"
            onClick={() => aoAlterar("")}
            className="absolute -right-1.5 -top-1.5 hidden h-5 w-5 items-center justify-center rounded-full bg-white text-xs font-bold text-rose-600 shadow ring-1 ring-slate-200 group-hover:flex"
          >
            ×
          </button>
        ) : null}

        {erro ? (
          <span className="absolute -bottom-4 left-0 whitespace-nowrap text-[10px] text-rose-600">
            {erro}
          </span>
        ) : null}

        {modal}
      </div>
    );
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

        {valor && !desabilitado && recorte ? (
          <button
            type="button"
            onClick={() => setEditor(valor)}
            className="rounded-lg bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-100"
          >
            Ajustar enquadramento
          </button>
        ) : null}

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
        {modal}
      </div>
    </div>
  );
}

export function BotaoExcluir({
  rotulo,
  aoClicar,
}: {
  rotulo: string;
  aoClicar: () => void;
}) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      title={rotulo}
      aria-label={rotulo}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
      >
        <path d="M3 6h18" />
        <path d="M8 6V4h8v2" />
        <path d="M19 6l-1 14H6L5 6" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
      </svg>
    </button>
  );
}

export function Card({
  titulo,
  valor,
  destaque,
  descricao,
  variante = "normal",
}: {
  titulo: string;
  valor: string;
  destaque?: "positivo" | "negativo" | "neutro";
  descricao?: string;
  variante?: "principal" | "compacto" | "normal";
}) {
  const cor =
    destaque === "positivo"
      ? "text-emerald-600"
      : destaque === "negativo"
        ? "text-rose-600"
        : "text-slate-900";

  const caixa =
    variante === "principal"
      ? "border-purple-200 p-6 ring-1 ring-purple-100"
      : variante === "compacto"
        ? "border-slate-200 p-4"
        : "border-slate-200 p-5";

  const tituloClasse =
    variante === "compacto"
      ? "text-xs font-medium text-slate-500"
      : "text-sm font-medium text-slate-500";

  const valorClasse =
    variante === "principal"
      ? "text-3xl sm:text-4xl"
      : variante === "compacto"
        ? "text-lg"
        : "text-xl sm:text-2xl";

  return (
    <div
      className={`min-w-0 rounded-2xl border bg-white shadow-sm ${caixa}`}
    >
      <p className={tituloClasse}>{titulo}</p>
      <p className={`mt-2 break-words font-bold ${valorClasse} ${cor}`}>
        {valor}
      </p>
      {descricao ? (
        <p className="mt-1 text-xs text-slate-500">{descricao}</p>
      ) : null}
    </div>
  );
}

export function BarraLista({
  itens,
  vazio,
  acao,
}: {
  itens: ItemBarra[];
  vazio: string;
  acao?: { rotulo: string; aoClicar: () => void };
}) {
  if (itens.length === 0) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <p className="text-sm text-slate-500">{vazio}</p>
        {acao ? (
          <button
            type="button"
            onClick={acao.aoClicar}
            className="rounded-lg bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-100"
          >
            {acao.rotulo}
          </button>
        ) : null}
      </div>
    );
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

export function EditorOpcoes({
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

export function ListaRolavel({ children }: { children: React.ReactNode }) {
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
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-10 items-end justify-center bg-gradient-to-t from-white to-transparent pb-1 pr-3">
          <span className="rounded-full bg-purple-600 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow">
            ↓ {restantes} {restantes === 1 ? "item" : "itens"} abaixo
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function CupomVisual({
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
