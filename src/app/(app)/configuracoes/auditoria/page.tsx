"use client";

import { useEffect, useState } from "react";

type Registro = {
  id: string;
  acao: string;
  entidade: string;
  entidadeId: string | null;
  detalhes: Record<string, unknown>;
  usuario: string;
  criadoEm: string;
};

export default function AuditoriaPage() {
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let cancelado = false;

    async function carregar() {
      try {
        const resposta = await fetch("/api/v1/audit?limit=200", { cache: "no-store" });
        const corpo = await resposta.json();

        if (cancelado) return;

        if (!resposta.ok) {
          setErro(corpo?.message ?? "Não foi possível carregar a auditoria.");
          return;
        }

        setRegistros(corpo.registros);
      } catch {
        if (!cancelado) setErro("Não foi possível carregar a auditoria.");
      } finally {
        if (!cancelado) setCarregando(false);
      }
    }

    carregar();

    return () => {
      cancelado = true;
    };
  }, []);

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Auditoria</h1>
        <p className="text-sm text-slate-500">
          Cancelamentos de venda e ajustes de estoque, com autor e horário.
        </p>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}

      {carregando ? (
        <p className="text-sm text-slate-500">Carregando…</p>
      ) : registros.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm">
          Nenhuma ação registrada ainda.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {registros.map((registro) => (
            <div key={registro.id} className="border-b border-slate-100 px-4 py-3 last:border-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-900">{registro.acao}</p>
                <p className="text-xs text-slate-500">
                  {new Date(registro.criadoEm).toLocaleString("pt-BR")}
                </p>
              </div>
              <p className="text-sm text-slate-600">{registro.usuario}</p>
              {Object.keys(registro.detalhes).length > 0 ? (
                <p className="mt-1 text-xs text-slate-500">
                  {Object.entries(registro.detalhes)
                    .map(([chave, valor]) => `${chave}: ${String(valor)}`)
                    .join(" • ")}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
