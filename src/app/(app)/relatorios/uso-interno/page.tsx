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
  cortesia?: boolean;
  motivoCortesia?: string;
  autorizadoPor?: string;
  total: number;
  itens: { nome: string; quantidade: number; precoUnitario: number }[];
};

type Venda = { cupomId: string; quantidade: number; custoUnitario: number };

export default function RelatorioUsoInterno() {
  const [de, setDe] = useState(() => primeiroDoMes(isoHoje()));
  const [ate, setAte] = useState(isoHoje);
  const [cupons, setCupons] = useState<Cupom[]>([]);
  const [vendas, setVendas] = useState<Venda[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/sales", { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível carregar as vendas.");
        if (cancelado) return;

        setCupons(((corpo.cupons ?? []) as Cupom[]).filter((cupom) => !(cupom as { cancelada?: boolean }).cancelada));
        setVendas(corpo.vendas ?? []);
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

  const linhas = useMemo(() => {
    const custoPorCupom = new Map<string, number>();
    const unidadesPorCupom = new Map<string, number>();

    vendas.forEach((item) => {
      custoPorCupom.set(
        item.cupomId,
        (custoPorCupom.get(item.cupomId) ?? 0) + item.quantidade * item.custoUnitario,
      );
      unidadesPorCupom.set(
        item.cupomId,
        (unidadesPorCupom.get(item.cupomId) ?? 0) + item.quantidade,
      );
    });

    return cupons
      .filter((cupom) => cupom.cortesia)
      .filter((cupom) => {
        const dia = dataLocal(cupom.dataHora);

        return dia >= de && dia <= ate;
      })
      .map((cupom) => ({
        ...cupom,
        custo: custoPorCupom.get(cupom.id) ?? 0,
        unidades: unidadesPorCupom.get(cupom.id) ?? 0,
        valorLoja: cupom.itens.reduce(
          (soma, item) => soma + item.quantidade * item.precoUnitario,
          0,
        ),
      }))
      .sort((a, b) => b.dataHora.localeCompare(a.dataHora));
  }, [cupons, vendas, de, ate]);

  const custoTotal = linhas.reduce((soma, item) => soma + item.custo, 0);
  const valorLoja = linhas.reduce((soma, item) => soma + item.valorLoja, 0);
  const unidades = linhas.reduce((soma, item) => soma + item.unidades, 0);

  function montarExportacao(): DadosExportacao {
    return {
      arquivo: `uso-interno-${de}-a-${ate}`,
      titulo: "Uso interno / cortesia",
      periodo: `Período: ${formatarData(de)} a ${formatarData(ate)}`,
      resumo: [
        { rotulo: "Retiradas", valor: String(linhas.length) },
        { rotulo: "Unidades baixadas", valor: String(unidades) },
        { rotulo: "Custo real", valor: moeda(custoTotal) },
        { rotulo: "Valor de loja evitado", valor: moeda(valorLoja) },
      ],
      colunas: [
        { titulo: "Cupom" },
        { titulo: "Data" },
        { titulo: "Motivo" },
        { titulo: "Autorizado por" },
        { titulo: "Itens" },
        { titulo: "Custo", tipo: "moeda" },
        { titulo: "Valor de loja", tipo: "moeda" },
      ],
      linhas: linhas.map((item) => [
        String(item.numero).padStart(6, "0"),
        formatarData(dataLocal(item.dataHora)),
        item.motivoCortesia || "",
        item.autorizadoPor || "",
        item.itens.map((produto) => produto.nome + " x" + produto.quantidade).join(" | "),
        item.custo,
        item.valorLoja,
      ]),
      total: ["Total", "", "", "", "", custoTotal, valorLoja],
    };
  }

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Uso interno / cortesia</h2>
        <p className="mt-1 text-xs text-slate-500">
          Saídas sem cobrança. Não entram como faturamento: aparecem como custo real
          e baixa de estoque.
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
        <Card titulo="Retiradas" valor={String(linhas.length)} />
        <Card titulo="Unidades baixadas" valor={String(unidades)} />
        <Card titulo="Custo real" valor={moeda(custoTotal)} destaque="negativo" />
        <Card titulo="Valor de loja evitado" valor={moeda(valorLoja)} />
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Retiradas no período</h2>
          <BotoesExportar dados={montarExportacao} desabilitado={linhas.length === 0} />
        </div>

        {linhas.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Nenhum uso interno no período.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {linhas.map((item) => (
              <div key={item.id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      Cupom {String(item.numero).padStart(6, "0")} ·{" "}
                      {formatarData(dataLocal(item.dataHora))}
                    </p>
                    <p className="text-xs text-slate-600">{item.motivoCortesia || "Sem motivo"}</p>
                    <p className="text-xs text-slate-500">
                      Autorizado por {item.autorizadoPor || "—"} · {item.unidades} un.
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-rose-700">-{moeda(item.custo)}</p>
                    <p className="text-xs text-slate-500">loja {moeda(item.valorLoja)}</p>
                  </div>
                </div>

                <ul className="mt-2 space-y-1 text-xs text-slate-600">
                  {item.itens.map((produto, indice) => (
                    <li key={produto.nome + indice}>
                      {produto.quantidade} × {produto.nome} ({moeda(produto.precoUnitario)})
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
