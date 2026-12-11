"use client";

import { useEffect, useRef, useState } from "react";
import { registrarHost } from "../lib/dialogo";
import type { PedidoDialogo } from "../lib/dialogo";

function descrever(pedido: PedidoDialogo) {
  const texto = pedido.mensagem;
  const perigo =
    pedido.perigo ??
    /\b(excluir|remover|apagar|descartar|substituir|zerar)\b/i.test(texto);
  const verbo = /^\s*(excluir|remover|apagar|descartar|substituir|importar|sair)\b/i.exec(
    texto,
  )?.[1];

  const confirmarTexto =
    pedido.confirmarTexto ??
    (verbo
      ? verbo.charAt(0).toUpperCase() + verbo.slice(1).toLowerCase()
      : pedido.tipo === "avisar"
        ? "Entendi"
        : "Confirmar");

  const titulo =
    pedido.titulo ??
    (pedido.tipo === "avisar"
      ? "Aviso"
      : perigo
        ? "Tem certeza?"
        : "Confirmar ação");

  return {
    perigo,
    confirmarTexto,
    titulo,
    cancelarTexto: pedido.cancelarTexto ?? "Cancelar",
  };
}

export default function ModalConfirmacao() {
  const [fila, setFila] = useState<PedidoDialogo[]>([]);
  const botaoPrincipal = useRef<HTMLButtonElement>(null);
  const atual = fila[0];

  useEffect(
    () => registrarHost((pedido) => setFila((lista) => [...lista, pedido])),
    [],
  );

  useEffect(() => {
    if (atual) botaoPrincipal.current?.focus();
  }, [atual]);

  useEffect(() => {
    if (!atual) return;

    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") {
        evento.preventDefault();
        fechar(false);
      }
    }

    window.addEventListener("keydown", aoTeclar);

    return () => window.removeEventListener("keydown", aoTeclar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atual]);

  function fechar(valor: boolean) {
    if (!atual) return;

    atual.resolver(valor);
    setFila((lista) => lista.slice(1));
  }

  if (!atual) return null;

  const { perigo, confirmarTexto, titulo, cancelarTexto } = descrever(atual);
  const ehAviso = atual.tipo === "avisar";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 p-4"
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) fechar(false);
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dialogo-titulo"
        aria-describedby="dialogo-mensagem"
        className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
      >
        <div
          className={
            "flex h-11 w-11 items-center justify-center rounded-full text-xl font-bold " +
            (perigo
              ? "bg-rose-100 text-rose-700"
              : "bg-purple-100 text-purple-700")
          }
        >
          {perigo ? "!" : ehAviso ? "i" : "?"}
        </div>

        <h2 id="dialogo-titulo" className="mt-4 text-lg font-bold text-slate-900">
          {titulo}
        </h2>
        <p
          id="dialogo-mensagem"
          className="mt-1 whitespace-pre-line text-sm text-slate-600"
        >
          {atual.mensagem}
        </p>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {ehAviso ? null : (
            <button
              type="button"
              onClick={() => fechar(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              {cancelarTexto}
            </button>
          )}
          <button
            ref={botaoPrincipal}
            type="button"
            onClick={() => fechar(true)}
            className={
              "rounded-xl px-5 py-2.5 text-sm font-semibold text-white " +
              (perigo
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-purple-600 hover:bg-purple-700")
            }
          >
            {confirmarTexto}
          </button>
        </div>
      </div>
    </div>
  );
}
