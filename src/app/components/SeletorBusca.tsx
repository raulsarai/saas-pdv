"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { classeInput } from "../lib/dominio";

export type OpcaoBusca = { valor: string; rotulo: string };

export default function SeletorBusca({
  valor,
  opcoes,
  aoAlterar,
  placeholder = "Selecionar",
  desabilitado = false,
}: {
  valor: string;
  opcoes: OpcaoBusca[];
  aoAlterar: (valor: string) => void;
  placeholder?: string;
  desabilitado?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;

    function aoClicarFora(evento: MouseEvent) {
      if (caixa.current && !caixa.current.contains(evento.target as Node)) {
        setAberto(false);
        setBusca("");
      }
    }

    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") {
        setAberto(false);
        setBusca("");
      }
    }

    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);

    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [aberto]);

  const ordenadas = useMemo(
    () => [...opcoes].sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR")),
    [opcoes],
  );

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    if (!termo) return ordenadas;

    return ordenadas.filter((opcao) => opcao.rotulo.toLowerCase().includes(termo));
  }, [busca, ordenadas]);

  const selecionada = opcoes.find((opcao) => opcao.valor === valor);

  function escolher(novo: string) {
    aoAlterar(novo);
    setAberto(false);
    setBusca("");
  }

  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        onClick={() => setAberto((atual) => !atual)}
        disabled={desabilitado}
        className={`${classeInput} flex h-11 items-center justify-between gap-2 text-left disabled:opacity-60`}
      >
        <span
          className={`min-w-0 flex-1 truncate whitespace-nowrap ${
            selecionada ? "text-slate-800" : "text-slate-400"
          }`}
        >
          {selecionada?.rotulo ?? placeholder}
        </span>
        <span className="shrink-0 text-slate-400">▾</span>
      </button>

      {aberto ? (
        <div className="absolute z-30 mt-1 w-full min-w-[14rem] rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          <input
            autoFocus
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="Buscar..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-purple-500"
          />

          <div className="mt-2 max-h-56 overflow-auto">
            {filtradas.length === 0 ? (
              <p className="px-2 py-3 text-sm text-slate-500">Nada encontrado.</p>
            ) : (
              filtradas.map((opcao) => (
                <button
                  key={opcao.valor}
                  type="button"
                  onClick={() => escolher(opcao.valor)}
                  title={opcao.rotulo}
                  className={`block w-full truncate whitespace-nowrap rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-100 ${
                    opcao.valor === valor
                      ? "bg-purple-50 font-semibold text-purple-700"
                      : "text-slate-700"
                  }`}
                >
                  {opcao.rotulo}
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
