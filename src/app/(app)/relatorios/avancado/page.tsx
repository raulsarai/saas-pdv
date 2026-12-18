"use client";

import { useEffect, useState } from "react";
import { brl } from "../../../lib/dominio";

type Relatorio = {
  plano: string;
  resumo: {
    faturamento: number;
    vendas: number;
    ticketMedio: number;
    cmv: number;
    cmvPct: number;
    lucroBruto: number;
    margemPct: number;
    perdas: number;
    comissoes: number;
  };
  comparativo: {
    faturamentoAnterior: number;
    variacaoPct: number;
    vendasAnterior: number;
    ticketAnterior: number;
  };
  curvaAbc: {
    nome: string;
    quantidade: number;
    faturamento: number;
    participacaoPct: number;
    acumuladoPct: number;
    classe: "A" | "B" | "C";
  }[];
};

const CORES: Record<string, string> = {
  A: "bg-emerald-100 text-emerald-800",
  B: "bg-amber-100 text-amber-800",
  C: "bg-slate-100 text-slate-600",
};

export default function RelatorioAvancadoPage() {
  const [dias, setDias] = useState(30);
  const [dados, setDados] = useState<Relatorio | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let cancelado = false;

    setCarregando(true);
    setErro("");

    fetch(`/api/v1/reports/advanced?dias=${dias}`, { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) {
          throw new Error(corpo?.message ?? `HTTP ${resposta.status}`);
        }

        if (!cancelado) setDados(corpo as Relatorio);
      })
      .catch((falha) => {
        if (!cancelado) setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [dias]);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-5 shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Relatórios avançados</h1>
          <p className="mt-1 text-sm text-slate-600">
            Faturamento, CMV, margem, perdas e curva ABC no período.
          </p>
        </div>

        <div className="flex rounded-full bg-slate-100 p-1">
          {[7, 30, 90, 180].map((opcao) => (
            <button
              key={opcao}
              type="button"
              onClick={() => setDias(opcao)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                dias === opcao ? "bg-purple-600 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {opcao} dias
            </button>
          ))}
        </div>
      </div>

      {erro ? (
        <div className="rounded-3xl bg-white p-6 text-sm text-rose-600 shadow-sm">{erro}</div>
      ) : null}

      {carregando && !dados ? (
        <div className="rounded-3xl bg-white p-6 text-sm text-slate-500 shadow-sm">
          Carregando relatório...
        </div>
      ) : null}

      {dados ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Cartao rotulo="Faturamento" valor={brl.format(dados.resumo.faturamento)} />
            <Cartao rotulo="Vendas" valor={String(dados.resumo.vendas)} />
            <Cartao rotulo="Ticket médio" valor={brl.format(dados.resumo.ticketMedio)} />
            <Cartao
              rotulo="Variação vs período anterior"
              valor={`${dados.comparativo.variacaoPct > 0 ? "+" : ""}${dados.comparativo.variacaoPct}%`}
              tom={dados.comparativo.variacaoPct >= 0 ? "bom" : "ruim"}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Cartao rotulo="CMV" valor={`${brl.format(dados.resumo.cmv)} · ${dados.resumo.cmvPct}%`} />
            <Cartao rotulo="Lucro bruto" valor={`${brl.format(dados.resumo.lucroBruto)} · ${dados.resumo.margemPct}%`} />
            <Cartao rotulo="Perdas" valor={brl.format(dados.resumo.perdas)} tom="ruim" />
            <Cartao rotulo="Comissões" valor={brl.format(dados.resumo.comissoes)} />
          </div>

          <div className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Curva ABC de produtos</h2>
              <p className="text-xs text-slate-500">
                A até 80% do faturamento, B até 95%, C o restante.
              </p>
            </div>

            {dados.curvaAbc.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">Sem vendas no período.</p>
            ) : (
              <div className="mt-3 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-2 py-2">#</th>
                      <th className="px-2 py-2">Produto</th>
                      <th className="px-2 py-2">Qtd</th>
                      <th className="px-2 py-2">Faturamento</th>
                      <th className="px-2 py-2">Part.</th>
                      <th className="px-2 py-2">Acum.</th>
                      <th className="px-2 py-2">Classe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.curvaAbc.map((item, indice) => (
                      <tr key={`${item.nome}-${indice}`} className="border-t border-slate-100">
                        <td className="px-2 py-2 text-slate-400">{indice + 1}</td>
                        <td className="px-2 py-2 font-medium text-slate-800">{item.nome}</td>
                        <td className="px-2 py-2">{item.quantidade}</td>
                        <td className="px-2 py-2">{brl.format(item.faturamento)}</td>
                        <td className="px-2 py-2">{item.participacaoPct}%</td>
                        <td className="px-2 py-2">{item.acumuladoPct}%</td>
                        <td className="px-2 py-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${CORES[item.classe]}`}
                          >
                            {item.classe}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Cartao({ rotulo, valor, tom }: { rotulo: string; valor: string; tom?: "bom" | "ruim" }) {
  const cor =
    tom === "bom" ? "text-emerald-700" : tom === "ruim" ? "text-rose-600" : "text-slate-900";

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{rotulo}</p>
      <p className={`mt-1 text-lg font-bold ${cor}`}>{valor}</p>
    </div>
  );
}
