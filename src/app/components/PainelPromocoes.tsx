"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { brl, classeInput } from "../lib/dominio";

type Campanha = {
  id: string;
  nome: string;
  unidades: number;
  receita: number;
  desconto: number;
  custo: number;
  margem: number;
};

type Resposta = {
  campanhas: Campanha[];
  totais: { unidades: number; receita: number; desconto: number; custo: number; margem: number };
};

export default function PainelPromocoes() {
  const [dias, setDias] = useState(30);
  const [resultado, setResultado] = useState<{ dias: number; dados: Resposta } | null>(null);
  const [falha, setFalha] = useState<{ dias: number; mensagem: string } | null>(null);

  useEffect(() => {
    let cancelado = false;

    fetch(`/api/v1/reports/promotions?dias=${dias}`, { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) throw new Error(corpo?.message ?? "Falha ao carregar promoções.");
        if (!cancelado) setResultado({ dias, dados: corpo as Resposta });
      })
      .catch((erro) => {
        if (!cancelado) {
          setFalha({
            dias,
            mensagem: erro instanceof Error ? erro.message : "Falha ao carregar promoções.",
          });
        }
      });

    return () => {
      cancelado = true;
    };
  }, [dias]);

  const dados = resultado && resultado.dias === dias ? resultado.dados : null;
  const erro = falha && falha.dias === dias ? falha.mensagem : "";
  const carregando = !dados && !erro;

  const campanhas = dados
    ? [...dados.campanhas].sort((a, b) => b.receita - a.receita).slice(0, 5)
    : [];
  const maiorReceita = campanhas.reduce((maior, item) => Math.max(maior, item.receita), 0);

  return (
    <div className="rounded-3xl bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Promoções</h2>
          <p className="text-xs text-slate-500">
            Receita, desconto concedido e margem das campanhas.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            aria-label="Período das promoções"
            value={dias}
            onChange={(evento) => setDias(Number(evento.target.value))}
            className={classeInput + " text-sm"}
          >
            <option value={7}>Últimos 7 dias</option>
            <option value={30}>Últimos 30 dias</option>
            <option value={90}>Últimos 90 dias</option>
            <option value={365}>Último ano</option>
          </select>
          <Link
            href="/relatorios/promocoes"
            className="whitespace-nowrap text-sm font-semibold text-purple-700 hover:text-purple-900"
          >
            Ver relatório completo
          </Link>
        </div>
      </div>

      {erro ? (
        <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{erro}</p>
      ) : null}

      {carregando ? <p className="mt-4 text-sm text-slate-500">Carregando…</p> : null}

      {dados ? (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Receita promocional</p>
              <p className="text-xl font-bold text-slate-900">{brl.format(dados.totais.receita)}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Desconto concedido</p>
              <p className="text-xl font-bold text-purple-700">{brl.format(dados.totais.desconto)}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Unidades vendidas</p>
              <p className="text-xl font-bold text-slate-900">{dados.totais.unidades}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Margem</p>
              <p
                className={
                  "text-xl font-bold " +
                  (dados.totais.margem >= 0 ? "text-emerald-700" : "text-rose-600")
                }
              >
                {dados.totais.margem.toFixed(1)}%
              </p>
            </div>
          </div>

          <div className="mt-5">
            <h3 className="text-sm font-semibold text-slate-700">Campanhas com maior receita</h3>

            {campanhas.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">Nenhuma venda com promoção no período.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {campanhas.map((item) => (
                  <div key={item.id}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <p className="min-w-0 truncate font-medium text-slate-800">{item.nome}</p>
                      <p className="shrink-0 text-slate-600">
                        {brl.format(item.receita)} ·{" "}
                        <span
                          className={
                            "font-semibold " +
                            (item.margem >= 0 ? "text-emerald-700" : "text-rose-600")
                          }
                        >
                          {item.margem.toFixed(1)}%
                        </span>
                      </p>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-gradient-to-r from-fuchsia-500 to-purple-600"
                        style={{
                          width: `${maiorReceita > 0 ? Math.max(4, (item.receita / maiorReceita) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.unidades} un. · desconto {brl.format(item.desconto)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
