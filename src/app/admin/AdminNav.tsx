"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/admin", texto: "Lojas", suporte: true },
  { href: "/admin/leads", texto: "Leads", suporte: false },
  { href: "/admin/cobranca", texto: "Cobrança", suporte: true },
  { href: "/admin/auditoria", texto: "Auditoria", suporte: true },
  { href: "/admin/metricas", texto: "Métricas", suporte: false },
  { href: "/admin/erros", texto: "Erros", suporte: false },
  { href: "/admin/avisos", texto: "Avisos", suporte: false },
  { href: "/admin/flags", texto: "Flags", suporte: false },
  { href: "/admin/planos", texto: "Planos", suporte: false },
  { href: "/admin/cupons", texto: "Cupons", suporte: false },
];

export default function AdminNav() {
  const caminho = usePathname() ?? "";
  const [papel, setPapel] = useState<"admin" | "suporte" | null>(null);

  useEffect(() => {
    fetch("/api/v1/auth/plataforma", { cache: "no-store" })
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((corpo: { papel?: "admin" | "suporte" } | null) => setPapel(corpo?.papel ?? null))
      .catch(() => setPapel(null));
  }, []);

  const visiveis = links.filter((link) => papel === "admin" || (papel === "suporte" && link.suporte));

  if (visiveis.length === 0) return null;

  return (
    <nav className="flex flex-wrap gap-2 rounded-2xl bg-white px-3 py-2 shadow-sm">
      {visiveis.map((link) => {
        const ativo = link.href === "/admin" ? caminho === "/admin" : caminho.startsWith(link.href);

        return (
          <Link
            key={link.href}
            href={link.href}
            className={
              "rounded-full px-3 py-1.5 text-xs font-semibold " +
              (ativo ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200")
            }
          >
            {link.texto}
          </Link>
        );
      })}
    </nav>
  );
}
