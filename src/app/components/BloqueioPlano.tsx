"use client";

import { NOME_PLANO, planoDoRecurso, type Recurso } from "../lib/planos";

export default function BloqueioPlano({
  recurso,
  compacto = false,
}: {
  recurso: Recurso;
  compacto?: boolean;
}) {
  const plano = planoDoRecurso(recurso);
  const rotulo = `Disponível no plano ${NOME_PLANO[plano]}`;

  if (compacto) {
    return (
      <div className="flex h-full min-h-24 flex-col justify-between rounded-2xl border border-dashed border-slate-300 bg-white/60 p-4">
        <span className="h-2 w-16 rounded-full bg-slate-200" aria-hidden="true" />
        <span className="text-xs font-semibold text-slate-500">{rotulo}</span>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 p-6">
      <div className="space-y-2" aria-hidden="true">
        <span className="block h-3 w-32 rounded-full bg-slate-200" />
        <span className="block h-3 w-48 rounded-full bg-slate-100" />
        <span className="block h-24 w-full rounded-2xl bg-slate-100" />
      </div>
      <p className="mt-4 text-xs font-semibold text-slate-500">{rotulo}</p>
    </div>
  );
}
