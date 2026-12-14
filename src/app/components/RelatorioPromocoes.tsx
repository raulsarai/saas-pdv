"use client";

import { useEffect, useState } from "react";
import BotoesExportar from "./BotoesExportar";
import type { DadosExportacao } from "../lib/exportar";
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

const rotulosPeriodo: Record<number, string> = {
  7: "Últimos 7 dias",
  30: "Últimos 30 dias",
  90: "Últimos 90 dias",
  365: "Último ano",
};

export default function RelatorioPromocoes() {
  const [dias, setDias] = useState(30);
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let cancelado = false;

    fetch(`/api/v1/reports/promotions?dias=${dias}`, { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) throw new Error(corpo?.message ?? "Falha ao carregar o relatório.");
        if (!cancelado) setDados(corpo);
      })
      .catch((falha) => {
        if (!cancelado) {
          setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
        }
      });

    return () => {
      cancelado = true;
    };
  }, [dias]);

  function montarExportacao(): DadosExportacao {
    const campanhas = dados?.campanhas ?? [];
    const totais = dados?.totais ?? { unidades: 0, receita: 0, desconto: 0, custo: 0, margem: 0 };

    return {
      arquivo: `relatorio-promocoes-${dias}-dias`,
      titulo: "Resultado de promoções",
      periodo: rotulosPeriodo[dias] ?? `Últimos ${dias} dias`,
      resumo: [
        { rotulo: "Receita promocional", valor: brl.format(totais.receita) },
        { rotulo: "Desconto concedido", valor: brl.format(totais.desconto) },
        { rotulo: "Unidades vendidas", valor: String(totais.unidades) },
        { rotulo: "Margem", valor: `${totais.margem.toFixed(1)}%` },
      ],
      colunas: [
        { titulo: "Campanha", tipo: "texto" },
        { titulo: "Unidades", tipo: "inteiro" },
        { titulo: "Receita", tipo: "moeda" },
        { titulo: "Desconto", tipo: "moeda" },
        { titulo: "Custo", tipo: "moeda" },
        { titulo: "Margem", tipo: "percentual" },
      ],
      linhas: campanhas.map((item) => [
        item.nome,
        item.unidades,
        item.receita,
        item.desconto,
        item.custo,
        item.margem,
      ]),
      total: ["Total", totais.unidades, totais.receita, totais.desconto, totais.custo, totais.margem],
    };
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Resultado de promoções</h1>
          <p className="text-sm text-slate-500">
            Receita, desconto concedido e margem por campanha.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-medium text-slate-700">
            Período
            <select
              value={dias}
              onChange={(evento) => setDias(Number(evento.target.value))}
              className={classeInput + " mt-1 block"}
            >
              <option value={7}>Últimos 7 dias</option>
              <option value={30}>Últimos 30 dias</option>
              <option value={90}>Últimos 90 dias</option>
              <option value={365}>Último ano</option>
            </select>
          </label>

          <BotoesExportar
            dados={montarExportacao}
            desabilitado={!dados || dados.campanhas.length === 0}
          />
        </div>
      </div>

      {erro ? (
        <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{erro}</p>
      ) : null}

      {dados ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-3xl bg-white p-5 shadow-sm">
              <p className="text-xs text-slate-500">Receita promocional</p>
              <p className="text-2xl font-bold text-slate-900">{brl.format(dados.totais.receita)}</p>
            </div>
            <div className="rounded-3xl bg-white p-5 shadow-sm">
              <p className="text-xs text-slate-500">Desconto concedido</p>
              <p className="text-2xl font-bold text-purple-700">{brl.format(dados.totais.desconto)}</p>
            </div>
            <div className="rounded-3xl bg-white p-5 shadow-sm">
              <p className="text-xs text-slate-500">Unidades vendidas</p>
              <p className="text-2xl font-bold text-slate-900">{dados.totais.unidades}</p>
            </div>
            <div className="rounded-3xl bg-white p-5 shadow-sm">
              <p className="text-xs text-slate-500">Margem</p>
              <p className="text-2xl font-bold text-emerald-700">{dados.totais.margem.toFixed(1)}%</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-3xl bg-white p-6 shadow-sm">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3">Campanha</th>
                  <th className="py-3 text-right">Unidades</th>
                  <th className="py-3 text-right">Receita</th>
                  <th className="py-3 text-right">Desconto</th>
                  <th className="py-3 text-right">Custo</th>
                  <th className="py-3 text-right">Margem</th>
                </tr>
              </thead>
              <tbody>
                {dados.campanhas.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      Nenhuma venda com promoção no período.
                    </td>
                  </tr>
                ) : (
                  dados.campanhas.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100 text-slate-700">
                      <td className="py-3 font-medium">{item.nome}</td>
                      <td className="py-3 text-right">{item.unidades}</td>
                      <td className="py-3 text-right font-semibold">{brl.format(item.receita)}</td>
                      <td className="py-3 text-right text-purple-700">
                        {brl.format(item.desconto)}
                      </td>
                      <td className="py-3 text-right">{brl.format(item.custo)}</td>
                      <td className="py-3 text-right font-semibold">
                        {item.margem.toFixed(1)}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}
