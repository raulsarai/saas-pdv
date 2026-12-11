"use client";

import { useEffect, useState } from "react";

type Estado = { pendencias: string[]; salvando: boolean; erro: string };

const vazio: Estado = { pendencias: [], salvando: false, erro: "" };

export default function BarraSalvar() {
  const [estado, setEstado] = useState<Estado>(vazio);

  useEffect(() => {
    const atual = (window as unknown as { __salvarEstado?: Estado }).__salvarEstado;

    if (atual) setEstado(atual);

    function aoMudar(evento: Event) {
      setEstado((evento as CustomEvent<Estado>).detail);
    }

    window.addEventListener("salvar-estado", aoMudar);

    return () => window.removeEventListener("salvar-estado", aoMudar);
  }, []);

  const temPendencias = estado.pendencias.length > 0;

  useEffect(() => {
    if (!temPendencias) return;

    function avisar(evento: BeforeUnloadEvent) {
      evento.preventDefault();
    }

    window.addEventListener("beforeunload", avisar);

    return () => window.removeEventListener("beforeunload", avisar);
  }, [temPendencias]);

  if (!temPendencias) return null;

  function salvar() {
    window.dispatchEvent(new Event("salvar-alteracoes"));
  }

  function descartar() {
    if (window.confirm("Descartar as alterações não salvas e recarregar os dados do servidor?")) {
      window.location.reload();
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-4">
      <div className="flex w-full max-w-3xl flex-wrap items-center gap-3 rounded-2xl border border-orange-200 bg-white px-5 py-3 shadow-2xl">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">
            Alterações não salvas
          </p>
          <p className="truncate text-xs text-slate-600">
            {estado.pendencias.join(", ")}
          </p>
          {estado.erro ? (
            <p className="text-xs font-medium text-red-600">{estado.erro}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={descartar}
          disabled={estado.salvando}
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
        >
          Descartar
        </button>
        <button
          type="button"
          onClick={salvar}
          disabled={estado.salvando}
          className="rounded-xl bg-orange-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {estado.salvando ? "Salvando..." : "Salvar alterações"}
        </button>
      </div>
    </div>
  );
}
