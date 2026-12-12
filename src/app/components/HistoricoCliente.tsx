"use client";

import { useEffect, useState } from "react";
import { brl } from "../lib/dominio";
import { buscarHistorico } from "../lib/crm";
import type { Historico } from "../lib/crm";

export default function HistoricoCliente({
  cliente,
  aoFechar,
}: {
  cliente: { id: string; nome: string };
  aoFechar: () => void;
}) {
  const [dados, setDados] = useState<Historico | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") aoFechar();
    }

    document.addEventListener("keydown", aoTeclar);

    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aoFechar]);

  useEffect(() => {
    buscarHistorico(cliente.id)
      .then(setDados)
      .catch((falha) => setErro(falha instanceof Error ? falha.message : "Falha ao carregar."));
  }, [cliente.id]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-slate-900">{cliente.nome}</h2>
            <p className="text-xs text-slate-500">Histórico de compras</p>
          </div>
          <button
            type="button"
            onClick={aoFechar}
            className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
          >
            Fechar
          </button>
        </div>

        {erro ? (
          <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{erro}</p>
        ) : null}

        {dados ? (
          <>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-slate-50 p-3 text-center">
                <p className="text-xs text-slate-500">Compras</p>
                <p className="text-lg font-bold text-slate-900">{dados.resumo.compras}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3 text-center">
                <p className="text-xs text-slate-500">Total</p>
                <p className="text-lg font-bold text-slate-900">{brl.format(dados.resumo.total)}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3 text-center">
                <p className="text-xs text-slate-500">Ticket</p>
                <p className="text-lg font-bold text-slate-900">{brl.format(dados.resumo.ticket)}</p>
              </div>
            </div>

            <div className="mt-4 max-h-72 divide-y divide-slate-100 overflow-auto">
              {dados.vendas.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  Nenhuma compra registrada para este cliente.
                </p>
              ) : (
                dados.vendas.map((venda) => (
                  <div key={venda.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        Cupom {String(venda.numero).padStart(6, "0")}
                        {venda.status === "canceled" ? " · cancelada" : ""}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {new Date(venda.data).toLocaleDateString("pt-BR")} ·{" "}
                        {venda.itens.join(", ")}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-slate-700">
                      {brl.format(venda.total)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <p className="mt-3 text-center text-xs text-slate-400">
              O histórico é vinculado pelo nome do cliente informado no PDV.
            </p>
          </>
        ) : !erro ? (
          <p className="mt-6 text-center text-sm text-slate-500">Carregando...</p>
        ) : null}
      </div>
    </div>
  );
}
