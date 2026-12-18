"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import AdminNav from "./AdminNav";

export default function AdminPagina({
  titulo,
  subtitulo,
  children,
}: {
  titulo: string;
  subtitulo?: string;
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-slate-100 p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="rounded-3xl bg-gradient-to-r from-fuchsia-600 to-purple-600 px-6 py-4 text-white shadow-md">
          <Link href="/admin" className="text-xs font-semibold text-white/80 hover:text-white">
            ← Painel
          </Link>
          <h1 className="mt-1 text-xl font-bold">{titulo}</h1>
          {subtitulo ? <p className="text-xs text-white/80">{subtitulo}</p> : null}
        </header>

        <AdminNav />

        {children}
      </div>
    </main>
  );
}

export function Aviso({ texto, erro = false }: { texto: string; erro?: boolean }) {
  if (!texto) return null;

  return (
    <p
      className={
        "rounded-xl px-4 py-2 text-sm font-medium " + (erro ? "bg-rose-50 text-rose-700" : "bg-purple-50 text-purple-800")
      }
    >
      {texto}
    </p>
  );
}

export function Cartao({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-3xl bg-white p-5 shadow-sm">
      {titulo ? <h2 className="mb-3 text-base font-bold text-slate-900">{titulo}</h2> : null}
      {children}
    </section>
  );
}

export function Indicador({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-xs text-slate-500">{titulo}</p>
      <p className="mt-1 text-lg font-bold text-slate-900">{valor}</p>
      {detalhe ? <p className="mt-1 text-[11px] text-slate-500">{detalhe}</p> : null}
    </div>
  );
}
