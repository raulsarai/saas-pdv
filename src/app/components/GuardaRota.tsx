"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePermissoes } from "@/app/lib/usePermissoes";
import { MODULOS, moduloDaRota } from "@/app/lib/permissoes";

export default function GuardaRota({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { mapa, carregando, erro, podeRota } = usePermissoes();
  const modulo = moduloDaRota(pathname ?? "");

  if (carregando) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
        Verificando acesso...
      </div>
    );
  }

  if (erro) {
    return (
      <div className="rounded-2xl bg-rose-50 p-6 text-sm text-rose-700">
        Não foi possível verificar suas permissões: {erro}
      </div>
    );
  }

  if (!modulo || podeRota(pathname ?? "")) {
    return <>{children}</>;
  }

  const nome = MODULOS.find((item) => item.chave === modulo)?.nome ?? modulo;
  const liberados = Object.entries(mapa ?? {})
    .filter(([, valor]) => valor.ver)
    .map(([chave]) => MODULOS.find((item) => item.chave === chave)?.nome ?? chave);

  return (
    <div className="mx-auto max-w-lg space-y-4 rounded-3xl bg-white p-8 text-center shadow-sm">
      <h1 className="text-xl font-bold text-slate-900">Acesso restrito</h1>
      <p className="text-sm text-slate-600">
        Seu papel não inclui <strong>{nome}</strong>. Fale com o dono ou gerente se precisar
        deste acesso.
      </p>

      {liberados.length > 0 ? (
        <p className="text-xs text-slate-500">Você tem acesso a: {liberados.join(", ")}.</p>
      ) : null}

      <Link
        href="/dashboard"
        className="inline-block rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white"
      >
        Voltar ao dashboard
      </Link>
    </div>
  );
}
