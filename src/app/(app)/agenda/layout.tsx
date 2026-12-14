"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAgendaTermos } from "../../lib/useAgendaTermos";

export default function AgendaLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const termos = useAgendaTermos();
  const [restrito, setRestrito] = useState(false);

  useEffect(() => {
    let ativo = true;

    fetch("/api/v1/agenda/professionals", { cache: "no-store" })
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((corpo) => {
        if (ativo && corpo?.restritoAoProfissionalId) {
          setRestrito(true);
        }
      })
      .catch(() => null);

    return () => {
      ativo = false;
    };
  }, []);

  const abas = restrito
    ? [{ href: "/agenda", rotulo: "Minha agenda" }]
    : [
        { href: "/agenda", rotulo: "Agenda" },
        { href: "/agenda/servicos", rotulo: "Serviços" },
        { href: "/agenda/profissionais", rotulo: termos.profissionais },
        { href: "/agenda/configuracoes", rotulo: "Configurações da agenda" },
      ];

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap gap-2 rounded-2xl bg-white p-2 shadow-sm">
        {abas.map((aba) => {
          const ativa = aba.href === "/agenda" ? pathname === "/agenda" : pathname === aba.href || pathname.startsWith(aba.href + "/");

          return (
            <Link
              key={aba.href}
              href={aba.href}
              className={
                "rounded-xl px-4 py-2 text-sm font-semibold transition " +
                (ativa ? "bg-purple-600 text-white" : "text-slate-700 hover:bg-slate-100")
              }
            >
              {aba.rotulo}
            </Link>
          );
        })}
      </nav>

      {children}
    </div>
  );
}
