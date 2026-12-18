"use client";

import Link from "next/link";
import { useAssinatura } from "../lib/useAssinatura";

export default function BotaoUpgrade() {
  const dados = useAssinatura();

  if (!dados || !dados.podeGerenciar) return null;

  const { assinatura, planos } = dados;

  if (assinatura.status !== "trialing" && assinatura.status !== "active") {
    return null;
  }

  const posicao = planos.findIndex((plano) => plano.id === assinatura.plano.id);
  const haPlanoAcima = posicao >= 0 && posicao < planos.length - 1;

  if (!haPlanoAcima && assinatura.status !== "trialing") return null;

  return (
    <Link
      href="/configuracoes/assinatura"
      className="rounded-full bg-gradient-to-r from-white via-purple-100 to-purple-300 px-4 py-1.5 text-sm font-extrabold tracking-wide text-purple-800 shadow-md ring-2 ring-white/70 transition hover:brightness-105"
    >
      {assinatura.status === "trialing" ? "ASSINAR" : "UPGRADE"}
    </Link>
  );
}
