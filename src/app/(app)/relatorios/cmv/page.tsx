"use client";

import { useEffect, useMemo, useState } from "react";
import { Card } from "../../../components/ui";
import FiltroPeriodo from "../../../components/FiltroPeriodo";
import BotoesExportar from "../../../components/BotoesExportar";
import type { DadosExportacao } from "../../../lib/exportar";
import { calcularCustoUnitario } from "../../../lib/dominio";
import type { Produto } from "../../../lib/dominio";
import { useVendas } from "../../../lib/useVendas";
import { formatarData, isoHoje, moeda, percentual, primeiroDoMes } from "../../../lib/relatorios";

type Aba = "categoria" | "produto" | "dia";
type Grupo = { chave: string; nome: string; quantidade: number; receita: number; cmv: number };

const abas: { valor: Aba; rotulo: string; primeira: string }[] = [
  { valor: "categoria", rotulo: "Categorias", primeira: "Categoria" },
  { valor: "produto", rotulo: "Produtos", primeira: "Produto" },
  { valor: "dia", rotulo: "Dias", primeira: "Data" },
];

const numero = (valor: number, casas = 1) => valor.toFixed(casas).replace(".", ",");

export default function RelatorioCmv() {
  const { linhas, cortesias, erro, carregando } = useVendas();
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [categorias, setCategorias] = useState<{ id: string; nome: string }[]>([]);
  const [de, setDe] = useState(() => primeiroDoMes(isoHoje()));
  const [ate, setAte] = useState(isoHoje);
  const [aba, setAba] = useState<Aba>("categoria");

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/products", { cache: "no-store" })
      .then((resposta) => resposta.json().catch(() => null))
      .then((corpo) => {
        if (!cancelado) setProdutos(corpo?.produtos ?? []);
      })
      .catch(() => undefined);

    fetch("/api/v1/catalog", { cache: "no-store" })
      .then((resposta) => resposta.json().catch(() => null))
      .then((corpo) => {
        if (!cancelado) setCategorias(corpo?.categorias ?? []);
      })
      .catch(() => undefined);

    return () => {
      cancelado = true;
    };
  }, []);

  const periodo = useMemo(() => linhas.filter((linha) => linha.data >= de && linha.data <= ate), [linhas, de, ate]);

  const totais = useMemo(() => {
    let receita = 0;
    let cmv = 0;
    let embutidos = 0;

    periodo.forEach((linha) => {
      const total = linha.quantidade * linha.precoPraticado;

      receita += total;
      cmv += linha.quantidade * linha.custoUnitario;
      embutidos += (total * (linha.percEmbutidos || 0)) / 100;
    });

    const usoInterno = cortesias
      .filter((linha) => linha.data >= de && linha.data <= ate)
      .reduce((soma, linha) => soma + linha.quantidade * linha.custoUnitario, 0);

    return { receita, cmv, embutidos, usoInterno };
  }, [periodo, cortesias, de, ate]);

  const lucroBruto = totais.receita - totais.cmv;
  const lucroLiquido = lucroBruto - totais.embutidos;
  const cmvPct = totais.receita > 0 ? (totais.cmv / totais.receita) * 100 : 0;
  const margemBruta = totais.receita > 0 ? (lucroBruto / totais.receita) * 100 : 0;
  const markup = totais.cmv > 0 ? (totais.receita / totais.cmv - 1) * 100 : 0;

  const valorEstoque = useMemo(
    () =>
      produtos
        .filter((produto) => !produto.ehKit)
        .reduce(
          (soma, produto) =>
            soma +
            calcularCustoUnitario(produto) *
              produto.variacoes.reduce((unidades, variacao) => unidades + Math.max(0, variacao.estoque), 0),
          0,
        ),
    [produtos],
  );

  const diasPeriodo = Math.max(
    1,
    Math.round((new Date(ate + "T12:00:00Z").getTime() - new Date(de + "T12:00:00Z").getTime()) / 86400000) + 1,
  );
  const giroEstoque = valorEstoque > 0 ? totais.cmv / valorEstoque : null;
  const diasDeEstoque = totais.cmv > 0 ? valorEstoque / (totais.cmv / diasPeriodo) : null;

  const grupos = useMemo<Grupo[]>(() => {
    const nomes = new Map(categorias.map((categoria) => [categoria.id, categoria.nome]));
    const mapa = new Map<string, Grupo>();

    periodo.forEach((linha) => {
      const chave = aba === "categoria" ? linha.categoriaId || "" : aba === "produto" ? linha.produtoId : linha.data;
      const nome =
        aba === "categoria"
          ? nomes.get(linha.categoriaId ?? "") ?? "Sem categoria"
          : aba === "produto"
            ? linha.nomeProduto
            : formatarData(linha.data);
      const atual = mapa.get(chave) ?? { chave, nome, quantidade: 0, receita: 0, cmv: 0 };

      mapa.set(chave, {
        ...atual,
        quantidade: atual.quantidade + linha.quantidade,
        receita: atual.receita + linha.quantidade * linha.precoPraticado,
        cmv: atual.cmv + linha.quantidade * linha.custoUnitario,
      });
    });

    return Array.from(mapa.values())
      .filter((grupo) => grupo.quantidade !== 0 || Math.abs(grupo.receita) > 0.004)
      .sort((a, b) => (aba === "dia" ? b.chave.localeCompare(a.chave) : b.receita - a.receita));
  }, [periodo, categorias, aba]);

  const rotuloAba = abas.find((item) => item.valor === aba)?.primeira ?? "";

  function montarExportacao(): DadosExportacao {
    return {
      arquivo: `cmv-${aba}-${de}-a-${ate}`,
      titulo: `CMV por ${rotuloAba.toLowerCase()}`,
      periodo: `Período: ${formatarData(de)} a ${formatarData(ate)}`,
      resumo: [
        { rotulo: "Faturamento", valor: moeda(totais.receita) },
        { rotulo: "CMV", valor: moeda(totais.cmv) },
        { rotulo: "CMV sobre a receita", valor: percentual(cmvPct) },
        { rotulo: "Lucro bruto", valor: moeda(lucroBruto) },
        { rotulo: "Margem bruta", valor: percentual(margemBruta) },
        { rotulo: "Custos embutidos", valor: moeda(totais.embutidos) },
        { rotulo: "Lucro antes das comissões", valor: moeda(lucroLiquido) },
        { rotulo: "Uso interno (custo, fora do CMV)", valor: moeda(totais.usoInterno) },
      ],
      colunas: [
        { titulo: rotuloAba },
        { titulo: "Qtd.", tipo: "inteiro" },
        { titulo: "Faturamento", tipo: "moeda" },
        { titulo: "CMV", tipo: "moeda" },
        { titulo: "CMV %", tipo: "percentual" },
        { titulo: "Lucro bruto", tipo: "moeda" },
        { titulo: "Margem bruta", tipo: "percentual" },
      ],
      linhas: grupos.map((grupo) => [
        grupo.nome,
        grupo.quantidade,
        grupo.receita,
        grupo.cmv,
        grupo.receita > 0 ? (grupo.cmv / grupo.receita) * 100 : 0,
        grupo.receita - grupo.cmv,
        grupo.receita > 0 ? ((grupo.receita - grupo.cmv) / grupo.receita) * 100 : 0,
      ]),
      total: [
        "Total",
        grupos.reduce((soma, grupo) => soma + grupo.quantidade, 0),
        totais.receita,
        totais.cmv,
        cmvPct,
        lucroBruto,
        margemBruta,
      ],
    };
  }

  const botao = (ativo: boolean) =>
    "rounded-full px-4 py-2 text-sm font-semibold transition " +
    (ativo ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200");

  const cascata = [
    { rotulo: "Faturamento", valor: totais.receita, cor: "bg-purple-500" },
    { rotulo: "− CMV (custo do que foi vendido)", valor: totais.cmv, cor: "bg-slate-400" },
    { rotulo: "= Lucro bruto", valor: lucroBruto, cor: lucroBruto >= 0 ? "bg-emerald-500" : "bg-rose-500" },
    { rotulo: "− Custos embutidos (cartão, impostos, fixos)", valor: totais.embutidos, cor: "bg-amber-400" },
    { rotulo: "= Lucro antes das comissões", valor: lucroLiquido, cor: lucroLiquido >= 0 ? "bg-emerald-500" : "bg-rose-500" },
  ];

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">CMV – Custo da Mercadoria Vendida</h2>
        <p className="mt-1 text-xs text-slate-500">
          Quanto custou, a preço de compra, tudo o que você vendeu no período. É a base para saber a margem real da
          loja.
        </p>
        <div className="mt-4">
          <FiltroPeriodo de={de} ate={ate} aoMudar={(a, b) => { setDe(a); setAte(b); }} />
        </div>
        {erro ? <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}
        {carregando ? <p className="mt-4 text-xs text-slate-500">Carregando...</p> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card titulo="Faturamento" valor={moeda(totais.receita)} />
        <Card titulo="CMV" valor={moeda(totais.cmv)} descricao={percentual(cmvPct) + " do faturamento"} />
        <Card
          titulo="Lucro bruto"
          valor={moeda(lucroBruto)}
          destaque={lucroBruto >= 0 ? "positivo" : "negativo"}
          descricao={"Margem bruta " + percentual(margemBruta) + " · markup " + percentual(markup)}
        />
        <Card
          titulo="Giro do estoque"
          valor={giroEstoque === null ? "—" : numero(giroEstoque, 2) + "x"}
          descricao={
            diasDeEstoque === null
              ? "Sem vendas no período"
              : "Estoque de hoje dura ~" + Math.round(diasDeEstoque) + " dias no ritmo do período"
          }
        />
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Do faturamento ao lucro</h2>
        <div className="mt-4 space-y-3">
          {cascata.map((linha) => (
            <div key={linha.rotulo}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium text-slate-700">{linha.rotulo}</span>
                <span className="shrink-0 font-semibold text-slate-900">
                  {moeda(linha.valor)}
                  {totais.receita > 0 ? (
                    <span className="ml-2 text-xs font-normal text-slate-500">{percentual((linha.valor / totais.receita) * 100)}</span>
                  ) : null}
                </span>
              </div>
              <div className="mt-1 h-3 rounded-full bg-slate-100">
                <div
                  className={"h-3 rounded-full " + linha.cor}
                  style={{ width: (totais.receita > 0 ? Math.min(100, Math.max(0, (Math.abs(linha.valor) / totais.receita) * 100)) : 0) + "%" }}
                />
              </div>
            </div>
          ))}
        </div>
        {totais.usoInterno > 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
            Uso interno no período: {moeda(totais.usoInterno)} de custo. Fica fora do CMV porque não houve venda;
            é despesa da loja.
          </p>
        ) : null}
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {abas.map((item) => (
              <button key={item.valor} type="button" className={botao(aba === item.valor)} onClick={() => setAba(item.valor)}>
                {item.rotulo}
              </button>
            ))}
          </div>
          <BotoesExportar dados={montarExportacao} desabilitado={grupos.length === 0} />
        </div>

        {grupos.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Sem vendas no período.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3">{rotuloAba}</th>
                  <th className="py-2 pr-3 text-right">Qtd.</th>
                  <th className="py-2 pr-3 text-right">Faturamento</th>
                  <th className="py-2 pr-3 text-right">CMV</th>
                  <th className="py-2 pr-3 text-right">CMV %</th>
                  <th className="py-2 pr-3 text-right">Lucro bruto</th>
                  <th className="py-2 text-right">Margem bruta</th>
                </tr>
              </thead>
              <tbody>
                {grupos.map((grupo) => {
                  const lucro = grupo.receita - grupo.cmv;
                  const margem = grupo.receita > 0 ? (lucro / grupo.receita) * 100 : 0;

                  return (
                    <tr key={grupo.chave || "sem"} className="border-b border-slate-100 text-slate-700">
                      <td className="max-w-[260px] truncate py-3 pr-3 font-medium text-slate-900">{grupo.nome}</td>
                      <td className="py-3 pr-3 text-right">{grupo.quantidade}</td>
                      <td className="py-3 pr-3 text-right">{moeda(grupo.receita)}</td>
                      <td className="py-3 pr-3 text-right">{moeda(grupo.cmv)}</td>
                      <td className="py-3 pr-3 text-right">{grupo.receita > 0 ? percentual((grupo.cmv / grupo.receita) * 100) : "—"}</td>
                      <td className={"py-3 pr-3 text-right font-semibold " + (lucro >= 0 ? "text-emerald-700" : "text-rose-700")}>{moeda(lucro)}</td>
                      <td className="py-3 text-right">{grupo.receita > 0 ? percentual(margem) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-4 text-xs text-slate-500">
          CMV = custo unitário real (compra, frete, embalagem e insumos) × unidades vendidas, usando o custo
          registrado no momento de cada venda. Cancelamentos descontam no dia em que ocorreram. Giro do estoque =
          CMV do período ÷ valor do estoque de hoje ({moeda(valorEstoque)} a custo); é uma estimativa, pois o
          sistema não guarda o estoque de cada dia.
        </p>
      </div>
    </section>
  );
}
