"use client";

import { useAssinatura } from "../lib/useAssinatura";

export default function FaixaTeste() {
  const dados = useAssinatura();

  if (!dados || dados.assinatura.status !== "trialing") return null;

  const dias = dados.assinatura.diasRestantes ?? 0;
  const encerrado = dias <= 0;

  const classe = encerrado
    ? "bg-rose-50 text-rose-900"
    : dias <= 3
      ? "bg-amber-50 text-amber-900"
      : "bg-purple-50 text-purple-900";

  const texto = encerrado
    ? "Seu período de teste terminou."
    : dias === 1
      ? "Teste grátis com todos os recursos do Scale · resta 1 dia."
      : `Teste grátis com todos os recursos do Scale · restam ${dias} dias.`;

  return (
    <p
      role="status"
      className={`rounded-2xl px-4 py-2 text-center text-sm font-semibold shadow-sm ${classe}`}
    >
      {texto}
    </p>
  );
}
