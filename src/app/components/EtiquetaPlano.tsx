"use client";

import { usePlano } from "../lib/usePlano";
import { NOME_PLANO, planoDoRecurso, type Recurso } from "../lib/planos";

export default function EtiquetaPlano({
  recurso,
  className = "",
}: {
  recurso: Recurso;
  className?: string;
}) {
  const { permite, carregando } = usePlano();

  if (carregando || permite(recurso)) return null;

  return (
    <span
      className={`inline-block w-fit justify-self-start self-start rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white ${className}`}
    >
      {NOME_PLANO[planoDoRecurso(recurso)].toUpperCase()}
    </span>
  );
}
