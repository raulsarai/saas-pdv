"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { usePlano } from "../lib/usePlano";
import { NOME_PLANO, planoDoRecurso, type Recurso } from "../lib/planos";

export default function GuardaPlano({
  recurso,
  children,
}: {
  recurso: Recurso;
  children: ReactNode;
}) {
  const { permite, carregando } = usePlano();

  if (carregando) {
    return <p className="text-sm text-slate-500">Verificando plano...</p>;
  }

  if (permite(recurso)) return <>{children}</>;

  const plano = planoDoRecurso(recurso);

  return (
    <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <h2 className="text-lg font-bold text-slate-900">Recurso do plano {NOME_PLANO[plano]}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
        Este recurso não está incluído no seu plano atual. Assine o {NOME_PLANO[plano]} para liberar.
      </p>
      <Link
        href="/configuracoes/assinatura"
        className="mt-5 inline-block rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-700"
      >
        Ver planos
      </Link>
    </section>
  );
}
