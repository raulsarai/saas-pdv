"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { classeInput } from "../lib/dominio";

export type OpcaoSelect = { valor: string; rotulo: string };

type Props = {
  valor: string;
  aoAlterar: (valor: string) => void;
  opcoes: OpcaoSelect[];
  placeholder?: string;
  desabilitado?: boolean;
  className?: string;
  limpavel?: boolean;
  acao?: boolean;
};

type Posicao = { left: number; width: number; top?: number; bottom?: number };

type Item = { valor: string; rotulo: string; limpar?: boolean };

const colador = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export default function SelectBusca({
  valor,
  aoAlterar,
  opcoes,
  placeholder = "Selecione",
  desabilitado = false,
  className = "",
  limpavel = false,
  acao = false,
}: Props) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [destaque, setDestaque] = useState(0);
  const [posicao, setPosicao] = useState<Posicao | null>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const campoBusca = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);

  const ordenadas = [...opcoes].sort((a, b) => colador.compare(a.rotulo, b.rotulo));
  const termo = normalizar(busca.trim());
  const filtradas = termo
    ? ordenadas.filter((item) => normalizar(item.rotulo).includes(termo))
    : ordenadas;

  const itens: Item[] = useMemo(() => {
    const base: Item[] = filtradas.map((item) => ({ ...item }));

    return limpavel && !acao && valor !== "" && !termo
      ? [{ valor: "", rotulo: placeholder, limpar: true }, ...base]
      : base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opcoes, busca, valor, limpavel, acao, placeholder]);

  const atual = opcoes.find((item) => item.valor === valor);
  const texto = acao ? placeholder : (atual?.rotulo ?? placeholder);
  const apagado = acao || !atual;

  function fechar(devolverFoco = false) {
    setAberto(false);
    if (devolverFoco) gatilho.current?.focus();
  }

  function abrir() {
    if (desabilitado) return;

    const caixa = gatilho.current?.getBoundingClientRect();

    if (!caixa) return;

    const abaixo = window.innerHeight - caixa.bottom;
    const subir = abaixo < 300 && caixa.top > abaixo;
    const largura = Math.max(caixa.width, 240);
    const esquerda = Math.max(8, Math.min(caixa.left, window.innerWidth - largura - 8));

    setPosicao({
      left: esquerda,
      width: largura,
      top: subir ? undefined : caixa.bottom + 4,
      bottom: subir ? window.innerHeight - caixa.top + 4 : undefined,
    });
    setBusca("");
    setDestaque(0);
    setAberto(true);
  }

  function escolher(item: Item) {
    aoAlterar(item.limpar ? "" : item.valor);
    fechar(true);
  }

  useEffect(() => {
    if (aberto) campoBusca.current?.focus();
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;

    function aoClicarFora(evento: MouseEvent) {
      const alvo = evento.target as Node;

      if (painel.current?.contains(alvo) || gatilho.current?.contains(alvo)) return;

      fechar();
    }

    function aoRolar(evento: Event) {
      if (painel.current?.contains(evento.target as Node)) return;

      fechar();
    }

    document.addEventListener("mousedown", aoClicarFora);
    window.addEventListener("scroll", aoRolar, true);
    window.addEventListener("resize", aoRolar);

    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      window.removeEventListener("scroll", aoRolar, true);
      window.removeEventListener("resize", aoRolar);
    };
  }, [aberto]);

  useEffect(() => {
    const elemento = lista.current?.children[destaque] as HTMLElement | undefined;

    elemento?.scrollIntoView({ block: "nearest" });
  }, [destaque, aberto]);

  function aoTeclar(evento: React.KeyboardEvent<HTMLInputElement>) {
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      setDestaque((indice) => Math.min(indice + 1, Math.max(itens.length - 1, 0)));
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      setDestaque((indice) => Math.max(indice - 1, 0));
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      if (itens[destaque]) escolher(itens[destaque]);
    } else if (evento.key === "Escape") {
      evento.preventDefault();
      evento.stopPropagation();
      fechar(true);
    } else if (evento.key === "Tab") {
      fechar();
    }
  }

  return (
    <>
      <button
        ref={gatilho}
        type="button"
        role="combobox"
        aria-expanded={aberto}
        aria-haspopup="listbox"
        disabled={desabilitado}
        onClick={() => (aberto ? fechar() : abrir())}
        className={
          classeInput +
          " flex items-center justify-between gap-2 text-left " +
          (className || "w-full")
        }
      >
        <span className={"min-w-0 flex-1 truncate " + (apagado ? "text-slate-400" : "")}>
          {texto}
        </span>
        <span aria-hidden="true" className="shrink-0 text-xs text-slate-400">
          ▾
        </span>
      </button>

      {aberto && posicao
        ? createPortal(
            <div
              ref={painel}
              style={{
                position: "fixed",
                left: posicao.left,
                width: posicao.width,
                top: posicao.top,
                bottom: posicao.bottom,
              }}
              className="z-[80] rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
            >
              <input
                ref={campoBusca}
                value={busca}
                onChange={(evento) => {
                  setBusca(evento.target.value);
                  setDestaque(0);
                }}
                onKeyDown={aoTeclar}
                placeholder="Buscar..."
                aria-label="Buscar na lista"
                className={classeInput + " w-full"}
              />

              <div
                ref={lista}
                role="listbox"
                className="mt-2 max-h-60 overflow-y-auto"
              >
                {itens.length === 0 ? (
                  <p className="px-3 py-2 text-sm text-slate-500">Nenhum resultado.</p>
                ) : (
                  itens.map((item, indice) => (
                    <div
                      key={(item.limpar ? "limpar:" : "") + item.valor}
                      role="option"
                      aria-selected={!item.limpar && item.valor === valor}
                      onMouseDown={(evento) => evento.preventDefault()}
                      onMouseEnter={() => setDestaque(indice)}
                      onClick={() => escolher(item)}
                      className={
                        "cursor-pointer rounded-lg px-3 py-2 text-sm " +
                        (item.limpar ? "text-slate-400 " : "text-slate-700 ") +
                        (indice === destaque ? "bg-purple-50 " : "") +
                        (!item.limpar && !acao && item.valor === valor
                          ? "font-semibold text-purple-800"
                          : "")
                      }
                    >
                      {item.rotulo}
                    </div>
                  ))
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
