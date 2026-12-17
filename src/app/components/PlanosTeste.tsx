"use client";

import Link from "next/link";
import { useAssinatura } from "../lib/useAssinatura";

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export default function PlanosTeste() {
  const dados = useAssinatura();

  if (!dados || dados.assinatura.status !== "trialing" || !dados.podeGerenciar) {
    return null;
  }

  const { assinatura, planos } = dados;
  const dias = assinatura.diasRestantes ?? 0;

  return (
    <div className="rounded-3xl bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Escolha seu plano
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {dias <= 0
              ? "Seu teste terminou. Contrate para continuar usando."
              : `Seu teste termina em ${dias} ${dias === 1 ? "dia" : "dias"}. Contrate agora para não interromper o uso.`}
          </p>
        </div>

        <Link
          href="/configuracoes/assinatura"
          className="rounded-full bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-700"
        >
          Ver detalhes e contratar
        </Link>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {planos.map((plano) => (
          <div
            key={plano.id}
            className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-slate-900">{plano.nome}</p>
              {plano.id === assinatura.plano.id ? (
                <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
                  Em teste
                </span>
              ) : null}
            </div>

            <p className="mt-2 text-2xl font-bold text-slate-900">
              {brl.format(plano.preco_mensal)}
              <span className="text-xs font-medium text-slate-500"> /mês</span>
            </p>
            <p className="text-xs text-slate-500">
              ou {brl.format(plano.preco_anual_mensal)}/mês no plano anual
            </p>

            <ul className="mt-3 space-y-1 text-xs text-slate-700">
              <li>
                {plano.limite_operadores === null
                  ? "Operadores de caixa ilimitados"
                  : `${plano.limite_operadores} ${plano.limite_operadores === 1 ? "operador de caixa" : "operadores de caixa"}`}
              </li>
              <li>{plano.modulos.length} módulos liberados</li>
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
