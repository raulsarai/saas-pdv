"use client";

import { useEffect, useState } from "react";
import { confirmar as confirmarDialogo } from "../lib/dialogo";

type Estado = { pendencias: string[]; salvando: boolean; erro: string };

const vazio: Estado = { pendencias: [], salvando: false, erro: "" };

type JanelaEstado = Window & {
  __salvarEstado?: Estado;
  __salvarEstadoInsumos?: Estado;
};

export default function BarraSalvar() {
  const [principal, setPrincipal] = useState<Estado>(vazio);
  const [insumos, setInsumos] = useState<Estado>(vazio);

  useEffect(() => {
    const janela = window as JanelaEstado;

    if (janela.__salvarEstado) setPrincipal(janela.__salvarEstado);
    if (janela.__salvarEstadoInsumos) setInsumos(janela.__salvarEstadoInsumos);

    function aoMudarPrincipal(evento: Event) {
      setPrincipal((evento as CustomEvent<Estado>).detail);
    }

    function aoMudarInsumos(evento: Event) {
      setInsumos((evento as CustomEvent<Estado>).detail);
    }

    window.addEventListener("salvar-estado", aoMudarPrincipal);
    window.addEventListener("salvar-estado-insumos", aoMudarInsumos);

    return () => {
      window.removeEventListener("salvar-estado", aoMudarPrincipal);
      window.removeEventListener("salvar-estado-insumos", aoMudarInsumos);
    };
  }, []);

  const pendencias = [...principal.pendencias, ...insumos.pendencias];
  const salvando = principal.salvando || insumos.salvando;
  const erro = principal.erro || insumos.erro;
  const temPendencias = pendencias.length > 0;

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

  async function descartar() {
    if ((await confirmarDialogo({
        titulo: "Descartar alterações?",
        mensagem:
          "As alterações não salvas serão perdidas e os dados serão recarregados do servidor.",
        confirmarTexto: "Descartar",
        cancelarTexto: "Continuar editando",
        perigo: true,
      }))) {
      window.location.reload();
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-4">
      <div className="flex w-full max-w-3xl flex-wrap items-center gap-3 rounded-2xl border border-purple-200 bg-white px-5 py-3 shadow-2xl">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">Alterações não salvas</p>
          <p className="truncate text-xs text-slate-600">{pendencias.join(", ")}</p>
          {erro ? <p className="text-xs font-medium text-rose-600">{erro}</p> : null}
        </div>
        <button
          type="button"
          onClick={descartar}
          disabled={salvando}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          Descartar
        </button>
        <button
          type="button"
          onClick={salvar}
          disabled={salvando}
          className="rounded-xl bg-purple-600 hover:bg-purple-700 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {salvando ? "Salvando..." : "Salvar alterações"}
        </button>
      </div>
    </div>
  );
}
