"use client";

import { useEffect, useState } from "react";
import ListaPlano from "../components/ListaPlano";

type Plano = {
  id: string;
  nome: string;
  precoMensal: number;
  precoAnualMensal: number;
  precoAnualTotal: number;
  limiteOperadores: number | null;
};

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export default function EscolherPlanoPage() {
  const [planos, setPlanos] = useState<Plano[]>([]);
  const [anual, setAnual] = useState(true);
  const [doLink, setDoLink] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [escolhendo, setEscolhendo] = useState("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    const vindo = new URLSearchParams(window.location.search).get("plano");

    if (vindo) setDoLink(vindo);

    fetch("/api/public/planos", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((dados: { planos: Plano[] }) => setPlanos(dados.planos))
      .catch(() => setErro("Não foi possível carregar os planos. Recarregue a página."))
      .finally(() => setCarregando(false));
  }, []);

  async function escolher(planoId: string) {
    if (escolhendo) return;

    setErro("");
    setEscolhendo(planoId);

    const resposta = await fetch("/api/v1/assinatura/plano-trial", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planoId }),
    }).catch(() => null);

    if (!resposta || !resposta.ok) {
      const corpo = resposta ? await resposta.json().catch(() => null) : null;

      setEscolhendo("");
      setErro(corpo?.message ?? "Não foi possível salvar o plano. Tente de novo.");
      return;
    }

    window.location.assign("/dashboard");
  }

  const cartoes = planos.map((p) => ({ id: p.id, nome: p.nome, limite_operadores: p.limiteOperadores }));

  return (
    <main className="min-h-screen bg-slate-100 px-6 py-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-purple-700">Etapa 6 de 6 · opcional</p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">Escolha seu plano</h1>
          <p className="mt-2 text-slate-600">
            Durante os 14 dias você testa todos os recursos do plano Scale, sem cartão. O plano escolhido aqui é o que vale depois do teste, e você pode mudar quando quiser.
          </p>
        </header>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setAnual(false)}
            className={"rounded-full px-4 py-2 text-sm font-semibold " + (!anual ? "bg-purple-600 text-white" : "bg-white text-slate-700")}
          >
            Mensal
          </button>
          <button
            type="button"
            onClick={() => setAnual(true)}
            className={"rounded-full px-4 py-2 text-sm font-semibold " + (anual ? "bg-purple-600 text-white" : "bg-white text-slate-700")}
          >
            Anual · 20% off
          </button>
        </div>

        {erro ? (
          <p role="alert" className="mx-auto max-w-xl rounded-xl bg-rose-50 px-4 py-3 text-center text-sm font-medium text-rose-700">
            {erro}
          </p>
        ) : null}

        {carregando ? (
          <p className="text-center text-slate-500">Carregando planos...</p>
        ) : (
          <div className="grid gap-4 pt-3 lg:grid-cols-3">
            {planos.map((plano) => {
              const destaque = plano.id === "pro";
              const escolhaDoLink = plano.id === doLink && !destaque;
              const preco = anual ? plano.precoAnualMensal : plano.precoMensal;

              return (
                <article
                  key={plano.id}
                  className={
                    "relative flex min-w-0 flex-col rounded-3xl bg-white p-6 shadow-sm " +
                    (destaque ? "shadow-lg ring-2 ring-orange-400" : escolhaDoLink ? "ring-2 ring-purple-500" : "")
                  }
                >
                  {destaque ? (
                    <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-orange-500 px-3 py-1 text-xs font-bold text-white shadow">
                      🔥 Melhor custo-benefício
                    </span>
                  ) : null}

                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-slate-900">{plano.nome}</h2>
                    {escolhaDoLink ? (
                      <span className="rounded-full bg-purple-100 px-2.5 py-1 text-xs font-semibold text-purple-800">
                        Sua escolha
                      </span>
                    ) : null}
                  </div>

                  <p className="mt-3 text-3xl font-bold text-slate-900">
                    {moeda.format(preco)} <span className="text-sm font-medium text-slate-500">/mês</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {anual
                      ? `${moeda.format(plano.precoAnualTotal)} por ano no PIX, ou 12x de ${moeda.format(plano.precoAnualMensal)} no cartão, com fidelidade de 12 meses (sem comprometer o limite do cartão)`
                      : "sem fidelidade"}
                  </p>

                  <ListaPlano
                    plano={{ id: plano.id, nome: plano.nome, limite_operadores: plano.limiteOperadores }}
                    planos={cartoes}
                  />

                  <button
                    type="button"
                    disabled={Boolean(escolhendo)}
                    onClick={() => escolher(plano.id)}
                    className="mt-5 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {escolhendo === plano.id ? "Salvando..." : "Quero o " + plano.nome}
                  </button>
                </article>
              );
            })}
          </div>
        )}

        <div className="text-center">
          <button
            type="button"
            disabled={Boolean(escolhendo)}
            onClick={() => window.location.assign("/dashboard")}
            className="text-sm font-semibold text-slate-600 underline hover:text-slate-900"
          >
            Decidir depois e ir para o sistema
          </button>
        </div>

        <p className="text-center text-xs text-slate-500">
          Sem cobrança durante o teste. Depois dele, você assina pelo PIX ou cartão de crédito.
        </p>
      </div>
    </main>
  );
}
