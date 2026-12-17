"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import GuardaPlano from "../../components/GuardaPlano";
import { usePlano } from "../../lib/usePlano";
import { NOME_PLANO, planoDoRecurso, type Recurso } from "../../lib/planos";

type Aba = { href: string; rotulo: string; exato?: boolean; recurso?: Recurso };

const abas: Aba[] = [
  { href: "/relatorios", rotulo: "Visão geral", exato: true },
  { href: "/relatorios/lucro", rotulo: "Lucro real", recurso: "rel.lucro" },
  { href: "/relatorios/vendas", rotulo: "Vendas", recurso: "rel.vendas" },
  { href: "/relatorios/estoque", rotulo: "Estoque", recurso: "rel.estoque" },
  { href: "/relatorios/caixa", rotulo: "Fechamentos de caixa", recurso: "rel.caixa" },
  { href: "/relatorios/curva-abc", rotulo: "Curva ABC", recurso: "rel.curva_abc" },
  { href: "/relatorios/cmv", rotulo: "CMV", recurso: "rel.cmv" },
  { href: "/relatorios/reposicao", rotulo: "Sugestão de compra", recurso: "rel.reposicao" },
  { href: "/relatorios/perdas", rotulo: "Perdas", recurso: "rel.perdas" },
  { href: "/relatorios/cancelamentos", rotulo: "Cancelamentos", recurso: "rel.cancelamentos" },
  { href: "/relatorios/clientes", rotulo: "Clientes", recurso: "rel.clientes" },
  { href: "/relatorios/uso-interno", rotulo: "Uso interno", recurso: "rel.uso_interno" },
  { href: "/relatorios/promocoes", rotulo: "Promoções", recurso: "rel.promocoes" },
];

function correspondente(pathname: string, aba: Aba) {
  return aba.exato
    ? pathname === aba.href
    : pathname === aba.href || pathname.startsWith(aba.href + "/");
}

export default function RelatoriosLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { permite } = usePlano();
  const abaAtual = abas.find((aba) => !aba.exato && correspondente(pathname, aba));

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white p-4 shadow-sm">
        <h1 className="px-2 text-xl font-bold text-slate-900">Relatórios</h1>
        <nav className="mt-3 flex flex-wrap gap-2" aria-label="Relatórios">
          {abas.map((aba) => {
            const ativa = correspondente(pathname, aba);
            const bloqueada = Boolean(aba.recurso) && !permite(aba.recurso as Recurso);

            if (bloqueada && aba.recurso) {
              const plano = NOME_PLANO[planoDoRecurso(aba.recurso)];

              return (
                <span
                  key={aba.href}
                  role="link"
                  aria-disabled="true"
                  tabIndex={0}
                  className="group relative cursor-not-allowed rounded-full border border-dashed border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-400 outline-none"
                >
                  {aba.rotulo}
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute -top-9 left-1/2 z-20 hidden -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white shadow-lg group-hover:block group-focus:block"
                  >
                    Disponível no plano {plano}
                  </span>
                </span>
              );
            }

            return (
              <Link
                key={aba.href}
                href={aba.href}
                className={
                  "rounded-full px-4 py-2 text-sm font-semibold transition " +
                  (ativa
                    ? "bg-purple-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200")
                }
              >
                {aba.rotulo}
              </Link>
            );
          })}
        </nav>
      </div>

      {abaAtual?.recurso ? (
        <GuardaPlano recurso={abaAtual.recurso}>{children}</GuardaPlano>
      ) : (
        children
      )}
    </div>
  );
}
