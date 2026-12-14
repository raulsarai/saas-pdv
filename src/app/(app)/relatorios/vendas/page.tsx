"use client";

import { useEffect, useMemo, useState } from "react";
import { Card } from "../../../components/ui";
import FiltroPeriodo from "../../../components/FiltroPeriodo";
import {
  dataLocal,
  formatarData,
  isoHoje,
  moeda,
  primeiroDoMes,
} from "../../../lib/relatorios";
import BotoesExportar from "../../../components/BotoesExportar";
import type { DadosExportacao } from "../../../lib/exportar";

type Cupom = {
  id: string;
  numero: number;
  dataHora: string;
  cliente: string;
  formaPagamento: string;
  itens: { nome: string; quantidade: number }[];
  subtotal: number;
  desconto: number;
  descontoFuncionario?: number;
  funcionario?: string;
  funcionarioPapel?: string;
  total: number;
  cancelada?: boolean;
  cancelamento?: { motivo: string; por: string; papel: string; em: string };
};

type Evento = { cupom: Cupom; sinal: 1 | -1; dia: string; momento: string };

function agrupar(eventos: Evento[], chave: (evento: Evento) => string) {
  const mapa = new Map<string, { vendas: number; total: number }>();

  eventos.forEach((evento) => {
    const atual = mapa.get(chave(evento)) ?? { vendas: 0, total: 0 };

    mapa.set(chave(evento), {
      vendas: atual.vendas + (evento.sinal > 0 ? 1 : 0),
      total: atual.total + evento.sinal * evento.cupom.total,
    });
  });

  return Array.from(mapa.entries()).map(([nome, dados]) => ({ nome, ...dados }));
}

export default function RelatorioVendas() {
  const [de, setDe] = useState(() => primeiroDoMes(isoHoje()));
  const [ate, setAte] = useState(isoHoje);
  const [cupons, setCupons] = useState<Cupom[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [limite, setLimite] = useState(50);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/sales", { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível carregar as vendas.");
        if (!cancelado) setCupons((corpo.cupons ?? []) as Cupom[]);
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
  }, []);

  useEffect(() => {
    setLimite(50);
  }, [de, ate]);

  const eventos = useMemo(() => {
    const lista: Evento[] = [];

    cupons.forEach((cupom) => {
      const dia = dataLocal(cupom.dataHora);

      if (dia >= de && dia <= ate) lista.push({ cupom, sinal: 1, dia, momento: cupom.dataHora });

      if (cupom.cancelada && cupom.cancelamento?.em) {
        const diaCancelamento = dataLocal(cupom.cancelamento.em);

        if (diaCancelamento >= de && diaCancelamento <= ate) {
          lista.push({ cupom, sinal: -1, dia: diaCancelamento, momento: cupom.cancelamento.em });
        }
      }
    });

    return lista.sort((a, b) => b.momento.localeCompare(a.momento));
  }, [cupons, de, ate]);

  const vendidos = eventos.filter((evento) => evento.sinal > 0);
  const cancelamentos = eventos.filter((evento) => evento.sinal < 0);
  const soma = (campo: (cupom: Cupom) => number, lista: Evento[] = eventos) =>
    lista.reduce((acumulado, evento) => acumulado + evento.sinal * campo(evento.cupom), 0);

  const faturamento = soma((cupom) => cupom.total);
  const valorCancelado = -soma((cupom) => cupom.total, cancelamentos);
  const descontos = soma((cupom) => cupom.desconto);
  const descontoFuncionario = soma((cupom) => cupom.descontoFuncionario ?? 0);
  const ticket = vendidos.length > 0 ? faturamento / vendidos.length : 0;
  const porPagamento = agrupar(eventos, (evento) => evento.cupom.formaPagamento || "Não informado").sort(
    (a, b) => b.total - a.total,
  );
  const porDia = agrupar(eventos, (evento) => evento.dia).sort((a, b) => a.nome.localeCompare(b.nome));
  const maiorDia = Math.max(0, ...porDia.map((item) => Math.abs(item.total)));


  function montarExportacao(): DadosExportacao {
    const unidades = (cupom: Cupom) => cupom.itens.reduce((soma, item) => soma + item.quantidade, 0);

    return {
      arquivo: `vendas-${de}-a-${ate}`,
      titulo: "Vendas e pagamentos",
      periodo: `Período: ${formatarData(de)} a ${formatarData(ate)}`,
      resumo: [
        { rotulo: "Vendas emitidas", valor: String(vendidos.length) },
        { rotulo: "Faturamento bruto", valor: moeda(faturamento + valorCancelado) },
        { rotulo: "Cancelamentos (dedução)", valor: "-" + moeda(valorCancelado) },
        { rotulo: "Faturamento líquido", valor: moeda(faturamento) },
        { rotulo: "Ticket médio", valor: moeda(ticket) },
        { rotulo: "Descontos dados", valor: moeda(descontos) },
      ],
      colunas: [
        { titulo: "Cupom" },
        { titulo: "Data" },
        { titulo: "Situação" },
        { titulo: "Cliente" },
        { titulo: "Pagamento" },
        { titulo: "Itens", tipo: "inteiro" },
        { titulo: "Subtotal", tipo: "moeda" },
        { titulo: "Desconto", tipo: "moeda" },
        { titulo: "Desc. funcionário", tipo: "moeda" },
        { titulo: "Funcionário" },
        { titulo: "Total", tipo: "moeda" },
      ],
      linhas: eventos.map((evento) => {
        const { cupom, sinal } = evento;

        return [
          String(cupom.numero).padStart(6, "0"),
          formatarData(evento.dia),
          sinal < 0
            ? "Cancelamento (venda de " + formatarData(dataLocal(cupom.dataHora)) + ")"
            : cupom.cancelada
              ? "Cancelada depois"
              : "Concluída",
          cupom.cliente,
          cupom.formaPagamento,
          sinal * unidades(cupom),
          sinal * cupom.subtotal,
          sinal * cupom.desconto,
          sinal * (cupom.descontoFuncionario ?? 0),
          cupom.funcionario ?? "",
          sinal * cupom.total,
        ];
      }),
      total: ["Total líquido", "", "", "", "", "", "", descontos, descontoFuncionario, "", faturamento],
    };
  }

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Vendas e pagamentos</h2>
        <p className="mt-1 text-xs text-slate-500">
          Vendas no dia em que foram feitas. Um cancelamento entra como dedução no dia em que foi cancelado.
        </p>
        <div className="mt-4">
          <FiltroPeriodo de={de} ate={ate} aoMudar={(a, b) => { setDe(a); setAte(b); }} />
        </div>
        {erro ? (
          <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p>
        ) : null}
        {carregando ? <p className="mt-4 text-xs text-slate-500">Carregando…</p> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card titulo="Faturamento líquido" valor={moeda(faturamento)} />
        <Card titulo="Cupons" valor={String(vendidos.length)} />
        <Card
          titulo="Cancelamentos"
          valor={"-" + moeda(valorCancelado)}
          destaque={valorCancelado > 0 ? "negativo" : "neutro"}
          descricao={cancelamentos.length + " cancelamento(s) no período"}
        />
        <Card titulo="Ticket médio" valor={moeda(ticket)} />
        <Card titulo="Descontos dados" valor={moeda(descontos)} />
        <Card titulo="Desconto funcionário" valor={moeda(descontoFuncionario)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Por forma de pagamento</h2>
          {porPagamento.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">Sem vendas no período.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {porPagamento.map((item) => (
                <div key={item.nome}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="font-medium text-slate-700">
                      {item.nome} <span className="text-xs text-slate-500">({item.vendas})</span>
                    </span>
                    <span className="font-semibold text-slate-900">{moeda(item.total)}</span>
                  </div>
                  <div className="mt-1 h-3 rounded-full bg-slate-100">
                    <div
                      className="h-3 rounded-full bg-purple-500"
                      style={{ width: (faturamento > 0 ? Math.max(0, (item.total / faturamento) * 100) : 0) + "%" }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Por dia</h2>
          {porDia.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">Sem vendas no período.</p>
          ) : (
            <div className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-1">
              {porDia.map((item) => (
                <div key={item.nome}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="font-medium text-slate-700">
                      {formatarData(item.nome)} <span className="text-xs text-slate-500">({item.vendas})</span>
                    </span>
                    <span className="font-semibold text-slate-900">{moeda(item.total)}</span>
                  </div>
                  <div className="mt-1 h-3 rounded-full bg-slate-100">
                    <div
                      className="h-3 rounded-full bg-fuchsia-500"
                      style={{ width: (maiorDia > 0 ? Math.max(0, (item.total / maiorDia) * 100) : 0) + "%" }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Cupons</h2>
          <BotoesExportar dados={montarExportacao} desabilitado={eventos.length === 0} />
        </div>

        {eventos.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Sem vendas no período.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3">Cupom</th>
                  <th className="py-2 pr-3">Data</th>
                  <th className="py-2 pr-3">Cliente</th>
                  <th className="py-2 pr-3">Pagamento</th>
                  <th className="py-2 pr-3 text-right">Itens</th>
                  <th className="py-2 pr-3 text-right">Desconto</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {eventos.slice(0, limite).map((evento) => {
                  const { cupom, sinal } = evento;
                  const unidades = cupom.itens.reduce((soma, item) => soma + item.quantidade, 0);

                  return (
                    <tr
                      key={cupom.id + (sinal < 0 ? ":cancelamento" : "")}
                      className={"border-b border-slate-100 " + (sinal < 0 ? "text-rose-700" : "text-slate-700")}
                    >
                      <td className="py-3 pr-3 font-medium">
                        {String(cupom.numero).padStart(6, "0")}
                        {sinal < 0 ? (
                          <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                            Cancelamento
                          </span>
                        ) : cupom.cancelada ? (
                          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            Cancelada depois
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 pr-3">{formatarData(evento.dia)}</td>
                      <td className="max-w-[200px] truncate py-3 pr-3">{cupom.cliente || "—"}</td>
                      <td className="py-3 pr-3">{cupom.formaPagamento}</td>
                      <td className="py-3 pr-3 text-right">{sinal * unidades}</td>
                      <td className="py-3 pr-3 text-right">{moeda(sinal * cupom.desconto)}</td>
                      <td className={"py-3 text-right font-semibold " + (sinal < 0 ? "text-rose-700" : "text-slate-900")}>
                        {moeda(sinal * cupom.total)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {eventos.length > limite ? (
          <button
            type="button"
            onClick={() => setLimite((atual) => atual + 50)}
            className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
          >
            Mostrar mais ({eventos.length - limite} restantes)
          </button>
        ) : null}
      </div>
    </section>
  );
}
