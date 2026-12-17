"use client";

import GuardaPlano from "../../components/GuardaPlano";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAgendaTermos } from "../../lib/useAgendaTermos";

function AgendaLayoutInterno({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const termos = useAgendaTermos();
  const [restrito, setRestrito] = useState<boolean | null>(null);

  useEffect(() => {
    let ativo = true;

    fetch("/api/v1/agenda/professionals", { cache: "no-store" })
      .then((resposta) => {
        if (!resposta.ok) throw new Error("Falha ao validar acesso.");
        return resposta.json();
      })
      .then((corpo) => {
        if (ativo) {
          setRestrito(Boolean(corpo?.restritoAoProfissionalId));
        }
      })
      .catch(() => {
        if (ativo) {
          setRestrito(true);
        }
      });

    return () => {
      ativo = false;
    };
  }, []);

  const abas =
    restrito === null
      ? []
      : restrito
        ? [{ href: "/agenda", rotulo: "Minha agenda" }]
        : [
            { href: "/agenda", rotulo: "Agenda" },
            { href: "/agenda/servicos", rotulo: "Serviços" },
            { href: "/agenda/profissionais", rotulo: termos.profissionais },
            { href: "/agenda/configuracoes", rotulo: "Configurações da agenda" },
          ];

  return (
    <div className="space-y-5">
      <nav className="flex min-h-[52px] flex-wrap gap-2 rounded-2xl bg-white p-2 shadow-sm">
        {abas.map((aba) => {
          const ativa =
            aba.href === "/agenda"
              ? pathname === "/agenda"
              : pathname === aba.href || pathname.startsWith(aba.href + "/");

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

export default function AgendaLayout({ children }: { children: ReactNode }) {
  return (
    <GuardaPlano recurso="agenda.modulo">
      <AgendaLayoutInterno>{children}</AgendaLayoutInterno>
    </GuardaPlano>
  );
}
