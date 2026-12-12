"use client";

import { useEffect, useState } from "react";
import { buscarAniversariantes } from "../lib/crm";
import type { Aniversariante } from "../lib/crm";
import { formatarTelefone } from "../lib/dominio";

function diaMes(data: string) {
  const [, mes, dia] = data.split("-");

  return `${dia}/${mes}`;
}

export default function Aniversariantes() {
  const [lista, setLista] = useState<Aniversariante[]>([]);
  const [erro, setErro] = useState("");

  useEffect(() => {
    buscarAniversariantes(30)
      .then(setLista)
      .catch((falha) => setErro(falha instanceof Error ? falha.message : "Falha ao carregar."));
  }, []);

  if (erro || lista.length === 0) return null;

  return (
    <div className="rounded-3xl border border-fuchsia-100 bg-fuchsia-50/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-fuchsia-900">
          Aniversariantes dos próximos 30 dias
        </h2>
        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-fuchsia-700">
          {lista.length} cliente{lista.length > 1 ? "s" : ""}
        </span>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {lista.map((cliente) => (
          <div
            key={cliente.id}
            className="flex min-w-0 items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{cliente.nome}</p>
              <p className="truncate text-xs text-slate-500">
                {diaMes(cliente.nascimento)} · faz {cliente.idade} anos
                {cliente.telefone ? ` · ${formatarTelefone(cliente.telefone)}` : ""}
              </p>
            </div>

            {cliente.telefone ? (
              <a
                href={`https://wa.me/55${cliente.telefone.replace(/\D/g, "")}`}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                WhatsApp
              </a>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
