"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { Card } from "../../../components/ui";
import FiltroPeriodo from "../../../components/FiltroPeriodo";
import BotoesExportar from "../../../components/BotoesExportar";
import type { DadosExportacao } from "../../../lib/exportar";
import { formatarData, isoHoje, moeda, primeiroDoMes } from "../../../lib/relatorios";

type Forma = {
  forma: string;
  dinheiro: boolean;
  esperado: number;
  contado: number;
  diferenca: number;
  vendas: number;
};

type Sessao = {
  id: string;
  abertoEm: string;
  fechadoEm: string;
  abertura: number;
  suprimentos: number;
  sangrias: number;
  esperado: number | null;
  contado: number | null;
  diferenca: number;
  diferencaTotal: number;
  observacao: string;
  formas: Forma[];
};

const formatarHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

function classeDiferenca(valor: number) {
  if (Math.abs(valor) < 0.01) return "text-emerald-700";

  return valor > 0 ? "text-sky-700" : "text-rose-700";
}

function textoDiferenca(valor: number) {
  if (Math.abs(valor) < 0.01) return "Confere";

  return (valor > 0 ? "Sobra " : "Falta ") + moeda(Math.abs(valor));
}

export default function RelatorioCaixa() {
  const [de, setDe] = useState(() => primeiroDoMes(isoHoje()));
  const [ate, setAte] = useState(isoHoje);
  const [sessoes, setSessoes] = useState<Sessao[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [aberta, setAberta] = useState("");

  useEffect(() => {
    let cancelado = false;

    fetch(`/api/v1/cash/history?de=${de}&ate=${ate}`, { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível carregar os fechamentos.");
        if (!cancelado) {
          setErro("");
          setSessoes((corpo.sessoes ?? []) as Sessao[]);
        }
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
  }, [de, ate]);

  const resumo = useMemo(() => {
    const sobras = sessoes.reduce((soma, item) => soma + Math.max(0, item.diferencaTotal), 0);
    const faltas = sessoes.reduce((soma, item) => soma + Math.min(0, item.diferencaTotal), 0);
    const comDiferenca = sessoes.filter((item) => Math.abs(item.diferencaTotal) >= 0.01).length;

    return { sobras, faltas, saldo: sobras + faltas, comDiferenca };
  }, [sessoes]);

  function montarExportacao(): DadosExportacao {
    return {
      arquivo: `fechamentos-de-caixa-${de}-a-${ate}`,
      titulo: "Fechamentos de caixa",
      periodo: `Período: ${formatarData(de)} a ${formatarData(ate)}`,
      resumo: [
        { rotulo: "Fechamentos", valor: String(sessoes.length) },
        { rotulo: "Com diferença", valor: String(resumo.comDiferenca) },
        { rotulo: "Sobras", valor: moeda(resumo.sobras) },
        { rotulo: "Faltas", valor: moeda(resumo.faltas) },
        { rotulo: "Saldo", valor: moeda(resumo.saldo) },
      ],
      colunas: [
        { titulo: "Fechado em" },
        { titulo: "Forma de pagamento" },
        { titulo: "Vendas", tipo: "inteiro" },
        { titulo: "Esperado", tipo: "moeda" },
        { titulo: "Contado", tipo: "moeda" },
        { titulo: "Diferença", tipo: "moeda" },
        { titulo: "Justificativa" },
      ],
      linhas: sessoes.flatMap((sessao) =>
        (sessao.formas.length > 0
          ? sessao.formas
          : [{ forma: "Dinheiro", dinheiro: true, esperado: sessao.esperado ?? 0, contado: sessao.contado ?? 0, diferenca: sessao.diferenca, vendas: 0 }]
        ).map((forma) => [
          formatarHora(sessao.fechadoEm),
          forma.forma,
          forma.vendas,
          forma.esperado,
          forma.contado,
          forma.diferenca,
          sessao.observacao,
        ]),
      ),
      total: [
        "Total",
        "",
        "",
        "",
        "",
        sessoes.reduce((soma, sessao) => soma + sessao.diferencaTotal, 0),
        "",
      ],
    };
  }

  function montarSessao(sessao: Sessao): DadosExportacao {
    const formas =
      sessao.formas.length > 0
        ? sessao.formas
        : [{ forma: "Dinheiro", dinheiro: true, esperado: sessao.esperado ?? 0, contado: sessao.contado ?? 0, diferenca: sessao.diferenca, vendas: 0 }];

    return {
      arquivo: `fechamento-caixa-${sessao.fechadoEm.slice(0, 10)}`,
      titulo: "Fechamento de caixa",
      periodo: `Aberto em ${formatarHora(sessao.abertoEm)} · fechado em ${formatarHora(sessao.fechadoEm)}`,
      resumo: [
        { rotulo: "Fundo de troco", valor: moeda(sessao.abertura) },
        { rotulo: "Suprimentos", valor: moeda(sessao.suprimentos) },
        { rotulo: "Sangrias", valor: moeda(sessao.sangrias) },
        { rotulo: "Diferença total", valor: textoDiferenca(sessao.diferencaTotal) },
        { rotulo: "Justificativa", valor: sessao.observacao || "—" },
      ],
      colunas: [
        { titulo: "Forma de pagamento" },
        { titulo: "Vendas", tipo: "inteiro" },
        { titulo: "Esperado", tipo: "moeda" },
        { titulo: "Contado", tipo: "moeda" },
        { titulo: "Diferença", tipo: "moeda" },
      ],
      linhas: formas.map((forma) => [forma.forma, forma.vendas, forma.esperado, forma.contado, forma.diferenca]),
      total: [
        "Total",
        "",
        formas.reduce((soma, forma) => soma + forma.esperado, 0),
        formas.reduce((soma, forma) => soma + forma.contado, 0),
        formas.reduce((soma, forma) => soma + forma.diferenca, 0),
      ],
    };
  }

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Fechamentos de caixa</h2>
        <p className="mt-1 text-xs text-slate-500">
          Histórico de cada fechamento, com o esperado, o contado e a diferença de cada forma de pagamento.
        </p>
        <div className="mt-4">
          <FiltroPeriodo de={de} ate={ate} aoMudar={(a, b) => { setDe(a); setAte(b); }} />
        </div>
        {erro ? <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}
        {carregando ? <p className="mt-4 text-xs text-slate-500">Carregando...</p> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card titulo="Fechamentos" valor={String(sessoes.length)} descricao={resumo.comDiferenca + " com diferença"} />
        <Card titulo="Sobras" valor={moeda(resumo.sobras)} destaque={resumo.sobras > 0 ? "positivo" : "neutro"} />
        <Card titulo="Faltas" valor={moeda(resumo.faltas)} destaque={resumo.faltas < 0 ? "negativo" : "neutro"} />
        <Card titulo="Saldo" valor={moeda(resumo.saldo)} destaque={resumo.saldo < 0 ? "negativo" : "neutro"} />
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Fechamentos</h2>
          <BotoesExportar dados={montarExportacao} desabilitado={sessoes.length === 0} />
        </div>

        {sessoes.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Nenhum caixa fechado no período.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3">Fechado em</th>
                  <th className="py-2 pr-3 text-right">Fundo</th>
                  <th className="py-2 pr-3 text-right">Dinheiro esperado</th>
                  <th className="py-2 pr-3 text-right">Dinheiro contado</th>
                  <th className="py-2 pr-3 text-right">Diferença total</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {sessoes.map((sessao) => (
                  <Fragment key={sessao.id}>
                    <tr className="border-b border-slate-100 text-slate-700">
                      <td className="py-3 pr-3 font-medium text-slate-900">{formatarHora(sessao.fechadoEm)}</td>
                      <td className="py-3 pr-3 text-right">{moeda(sessao.abertura)}</td>
                      <td className="py-3 pr-3 text-right">{sessao.esperado === null ? "—" : moeda(sessao.esperado)}</td>
                      <td className="py-3 pr-3 text-right">{sessao.contado === null ? "—" : moeda(sessao.contado)}</td>
                      <td className={"py-3 pr-3 text-right font-semibold " + classeDiferenca(sessao.diferencaTotal)}>
                        {textoDiferenca(sessao.diferencaTotal)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setAberta((atual) => (atual === sessao.id ? "" : sessao.id))}
                          className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          {aberta === sessao.id ? "Fechar" : "Detalhes"}
                        </button>
                      </td>
                    </tr>
                    {aberta === sessao.id ? (
                      <tr className="border-b border-slate-100 bg-slate-50">
                        <td colSpan={6} className="p-4">
                          <p className="text-xs text-slate-500">
                            Aberto em {formatarHora(sessao.abertoEm)} · suprimentos {moeda(sessao.suprimentos)} · sangrias{" "}
                            {moeda(sessao.sangrias)}
                          </p>
                          {sessao.formas.length === 0 ? (
                            <p className="mt-2 text-sm text-slate-500">
                              Fechamento anterior à conferência por forma: só o dinheiro foi conferido.
                            </p>
                          ) : (
                            <table className="mt-3 w-full text-left text-sm">
                              <thead>
                                <tr className="text-xs text-slate-500">
                                  <th className="py-1 pr-3">Forma</th>
                                  <th className="py-1 pr-3 text-right">Vendas</th>
                                  <th className="py-1 pr-3 text-right">Esperado</th>
                                  <th className="py-1 pr-3 text-right">Contado</th>
                                  <th className="py-1 text-right">Diferença</th>
                                </tr>
                              </thead>
                              <tbody>
                                {sessao.formas.map((forma) => (
                                  <tr key={forma.forma} className="text-slate-700">
                                    <td className="py-1.5 pr-3 font-medium">{forma.forma}</td>
                                    <td className="py-1.5 pr-3 text-right">{forma.vendas}</td>
                                    <td className="py-1.5 pr-3 text-right">{moeda(forma.esperado)}</td>
                                    <td className="py-1.5 pr-3 text-right">{moeda(forma.contado)}</td>
                                    <td className={"py-1.5 text-right font-semibold " + classeDiferenca(forma.diferenca)}>
                                      {textoDiferenca(forma.diferenca)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                          {sessao.observacao ? (
                            <p className="mt-3 text-sm text-slate-600">Justificativa: {sessao.observacao}</p>
                          ) : null}
                          <div className="mt-3">
                            <BotoesExportar dados={() => montarSessao(sessao)} />
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
