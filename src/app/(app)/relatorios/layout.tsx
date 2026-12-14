"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const abas = [
  { href: "/relatorios", rotulo: "Visão geral", exato: true },
  { href: "/relatorios/lucro", rotulo: "Lucro real" },
  { href: "/relatorios/vendas", rotulo: "Vendas" },
  { href: "/relatorios/estoque", rotulo: "Estoque" },
  { href: "/relatorios/caixa", rotulo: "Fechamentos de caixa" },
  { href: "/relatorios/curva-abc", rotulo: "Curva ABC" },
  { href: "/relatorios/cmv", rotulo: "CMV" },
  { href: "/relatorios/reposicao", rotulo: "Sugestão de compra" },
  { href: "/relatorios/perdas", rotulo: "Perdas" },
  { href: "/relatorios/cancelamentos", rotulo: "Cancelamentos" },
  { href: "/relatorios/clientes", rotulo: "Clientes" },
  { href: "/relatorios/uso-interno", rotulo: "Uso interno" },
  { href: "/relatorios/promocoes", rotulo: "Promoções" },
];

export default function RelatoriosLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white p-4 shadow-sm">
        <h1 className="px-2 text-xl font-bold text-slate-900">Relatórios</h1>
        <nav className="mt-3 flex flex-wrap gap-2" aria-label="Relatórios">
          {abas.map((aba) => {
            const ativa = aba.exato
              ? pathname === aba.href
              : pathname === aba.href || pathname.startsWith(aba.href + "/");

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

      {children}
    </div>
  );
}
