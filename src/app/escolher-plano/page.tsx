"use client";

import { useEffect, useState } from "react";

type Plano = {
  id: string;
  nome: string;
  precoMensal: number;
  precoAnualMensal: number;
  precoAnualTotal: number;
  limiteOperadores: number | null;
  destaques: string[];
};

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function textoEquipe(limite: number | null) {
  if (limite === null) return "Equipe ilimitada";

  return limite === 1 ? "1 membro além do dono" : `Até ${limite} membros além do dono`;
}

export default function EscolherPlanoPage() {
  const [planos, setPlanos] = useState<Plano[]>([]);
  const [ciclo, setCiclo] = useState<"MONTHLY" | "YEARLY">("YEARLY");
  const [sugerido, setSugerido] = useState("pro");
  const [carregando, setCarregando] = useState(true);
  const [escolhendo, setEscolhendo] = useState("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const vindo = params.get("plano");

    if (vindo) setSugerido(vindo);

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

  return (
    <main className="min-h-screen bg-slate-100 px-6 py-10">
      <div className="mx-auto max-w-5xl">
        <header className="text-center">
          <h1 className="text-3xl font-bold text-slate-900">Escolha seu plano</h1>
          <p className="mt-2 text-slate-600">
            Você tem 14 dias grátis, sem cartão. Pode trocar de plano durante o teste.
          </p>

          <div className="mx-auto mt-6 inline-flex rounded-full bg-white p-1 shadow-sm ring-1 ring-slate-200">
            <button
              type="button"
              onClick={() => setCiclo("MONTHLY")}
              className={`rounded-full px-5 py-2 text-sm font-semibold ${
                ciclo === "MONTHLY" ? "bg-purple-600 text-white" : "text-slate-600"
              }`}
            >
              Mensal
            </button>
            <button
              type="button"
              onClick={() => setCiclo("YEARLY")}
              className={`rounded-full px-5 py-2 text-sm font-semibold ${
                ciclo === "YEARLY" ? "bg-purple-600 text-white" : "text-slate-600"
              }`}
            >
              Anual · 20% de desconto
            </button>
          </div>
        </header>

        {erro ? (
          <p role="alert" className="mx-auto mt-6 max-w-xl rounded-xl bg-rose-50 px-4 py-3 text-center text-sm font-medium text-rose-700">
            {erro}
          </p>
        ) : null}

        {carregando ? (
          <p className="mt-10 text-center text-slate-500">Carregando planos...</p>
        ) : (
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {planos.map((plano, indice) => {
              const destaque = plano.id === sugerido;
              const preco = ciclo === "YEARLY" ? plano.precoAnualMensal : plano.precoMensal;

              return (
                <section
                  key={plano.id}
                  className={`flex flex-col rounded-3xl bg-white p-6 shadow-sm ${
                    destaque ? "ring-2 ring-purple-600" : "ring-1 ring-slate-200"
                  }`}
                >
                  {destaque ? (
                    <span className="mb-3 w-fit rounded-full bg-purple-100 px-3 py-1 text-xs font-semibold text-purple-700">
                      Recomendado
                    </span>
                  ) : null}

                  <h2 className="text-xl font-bold text-slate-900">{plano.nome}</h2>

                  <p className="mt-3 text-3xl font-bold text-slate-900">
                    {moeda.format(preco)}
                    <span className="text-base font-medium text-slate-500"> /mês</span>
                  </p>

                  {ciclo === "YEARLY" ? (
                    <p className="mt-1 text-xs text-slate-500">
                      No PIX: {moeda.format(plano.precoAnualTotal)} à vista. No cartão: 12 mensalidades de{" "}
                      {moeda.format(plano.precoAnualMensal)}, com fidelidade de 12 meses. Sem comprometer o limite do
                      cartão.
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">Sem fidelidade. Cancele quando quiser.</p>
                  )}

                  <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-700">
                    <li>✓ {textoEquipe(plano.limiteOperadores)}</li>
                    {indice > 0 ? <li>✓ Tudo do plano {planos[indice - 1].nome}</li> : null}
                    {plano.destaques.map((item) => (
                      <li key={item}>✓ {item}</li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    disabled={Boolean(escolhendo)}
                    onClick={() => escolher(plano.id)}
                    className={`mt-6 rounded-xl px-5 py-3 font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                      destaque
                        ? "bg-purple-600 text-white hover:bg-purple-700"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    {escolhendo === plano.id ? "Salvando..." : "Começar 14 dias grátis"}
                  </button>
                </section>
              );
            })}
          </div>
        )}

        <p className="mt-8 text-center text-xs text-slate-500">
          A cobrança só começa quando você decidir assinar, pelo PIX ou cartão de crédito.
        </p>
      </div>
    </main>
  );
}
