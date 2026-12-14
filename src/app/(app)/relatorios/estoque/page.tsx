"use client";

import { useEffect, useMemo, useState } from "react";
import { Card } from "../../../components/ui";
import CampoNumero from "../../../components/CampoNumero";
import { calcularCustoUnitario, classeInput } from "../../../lib/dominio";
import type { Produto } from "../../../lib/dominio";
import { formatarData, isoHoje, moeda } from "../../../lib/relatorios";
import BotoesExportar from "../../../components/BotoesExportar";
import type { DadosExportacao } from "../../../lib/exportar";

type Linha = {
  chave: string;
  produto: string;
  variacao: string;
  sku: string;
  estoque: number;
  custo: number;
  valor: number;
};

type Filtro = "todos" | "baixo" | "zerado";

export default function RelatorioEstoque() {
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [limiteBaixo, setLimiteBaixo] = useState(2);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/products", { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível carregar o estoque.");
        if (!cancelado) setProdutos(corpo.produtos ?? []);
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

  const linhas = useMemo<Linha[]>(
    () =>
      produtos
        .filter((produto) => !produto.ehKit)
        .flatMap((produto) => {
          const custo = calcularCustoUnitario(produto);

          return produto.variacoes.map((variacao) => ({
            chave: variacao.id,
            produto: produto.nome,
            variacao:
              Object.values(variacao.valores ?? {}).filter(Boolean).join(" / ") || "Único",
            sku: variacao.sku,
            estoque: variacao.estoque,
            custo,
            valor: custo * variacao.estoque,
          }));
        }),
    [produtos],
  );

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return linhas
      .filter((linha) => {
        if (filtro === "zerado" && linha.estoque > 0) return false;
        if (filtro === "baixo" && (linha.estoque <= 0 || linha.estoque > limiteBaixo)) return false;
        if (!termo) return true;

        return (
          linha.produto.toLowerCase().includes(termo) ||
          linha.variacao.toLowerCase().includes(termo) ||
          linha.sku.toLowerCase().includes(termo)
        );
      })
      .sort((a, b) => a.produto.localeCompare(b.produto, "pt-BR"));
  }, [linhas, busca, filtro, limiteBaixo]);

  const unidades = linhas.reduce((soma, linha) => soma + linha.estoque, 0);
  const valorTotal = linhas.reduce((soma, linha) => soma + linha.valor, 0);
  const zerados = linhas.filter((linha) => linha.estoque <= 0).length;
  const baixos = linhas.filter((linha) => linha.estoque > 0 && linha.estoque <= limiteBaixo).length;

  function montarExportacao(): DadosExportacao {
    const filtros = { todos: "Todos os itens", baixo: "Estoque baixo (até " + limiteBaixo + " un.)", zerado: "Sem estoque" };

    return {
      arquivo: "estoque",
      titulo: "Posição de estoque",
      periodo: `Posição em ${formatarData(isoHoje())} · ${filtros[filtro]}${busca.trim() ? ` · busca: ${busca.trim()}` : ""}`,
      resumo: [
        { rotulo: "Unidades em estoque", valor: String(unidades) },
        { rotulo: "Valor em estoque (custo)", valor: moeda(valorTotal) },
        { rotulo: "Sem estoque", valor: String(zerados) },
        { rotulo: "Estoque baixo", valor: String(baixos) },
      ],
      colunas: [
        { titulo: "Produto" },
        { titulo: "Variação" },
        { titulo: "SKU" },
        { titulo: "Estoque", tipo: "inteiro" },
        { titulo: "Custo unitário", tipo: "moeda" },
        { titulo: "Valor em estoque", tipo: "moeda" },
      ],
      linhas: visiveis.map((linha) => [
        linha.produto,
        linha.variacao,
        linha.sku,
        linha.estoque,
        linha.custo,
        linha.valor,
      ]),
      total: [
        "Total",
        "",
        "",
        visiveis.reduce((soma, linha) => soma + linha.estoque, 0),
        "",
        visiveis.reduce((soma, linha) => soma + linha.valor, 0),
      ],
    };
  }

  const botao = (ativo: boolean) =>
    "rounded-full px-4 py-2 text-sm font-semibold transition " +
    (ativo ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200");

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Posição de estoque</h2>
        <p className="mt-1 text-xs text-slate-500">
          Valor a custo unitário real (compra, frete, embalagem e insumos). Kits não entram.
        </p>
        {erro ? (
          <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p>
        ) : null}
        {carregando ? <p className="mt-4 text-xs text-slate-500">Carregando…</p> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card titulo="Unidades em estoque" valor={String(unidades)} />
        <Card titulo="Valor em estoque (custo)" valor={moeda(valorTotal)} />
        <Card titulo="Sem estoque" valor={String(zerados)} destaque={zerados > 0 ? "negativo" : "neutro"} />
        <Card titulo={"Estoque baixo (até " + limiteBaixo + ")"} valor={String(baixos)} />
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={botao(filtro === "todos")} onClick={() => setFiltro("todos")}>
              Todos
            </button>
            <button type="button" className={botao(filtro === "baixo")} onClick={() => setFiltro("baixo")}>
              Estoque baixo
            </button>
            <button type="button" className={botao(filtro === "zerado")} onClick={() => setFiltro("zerado")}>
              Sem estoque
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-xs font-medium text-slate-600">
              Baixo até (un.)
              <div className="w-28">
                <CampoNumero
                  valor={limiteBaixo}
                  aoAlterar={setLimiteBaixo}
                  decimais={0}
                  className={classeInput}
                />
              </div>
            </label>
            <input
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder="Buscar produto, variação ou SKU"
              className={classeInput + " w-64"}
            />
            <BotoesExportar dados={montarExportacao} desabilitado={visiveis.length === 0} />
          </div>
        </div>

        {visiveis.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Nenhum item encontrado.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3">Produto</th>
                  <th className="py-2 pr-3">Variação</th>
                  <th className="py-2 pr-3">SKU</th>
                  <th className="py-2 pr-3 text-right">Estoque</th>
                  <th className="py-2 pr-3 text-right">Custo unit.</th>
                  <th className="py-2 text-right">Valor</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((linha) => (
                  <tr key={linha.chave} className="border-b border-slate-100 text-slate-700">
                    <td className="max-w-[240px] truncate py-3 pr-3 font-medium text-slate-900">
                      {linha.produto}
                    </td>
                    <td className="py-3 pr-3">{linha.variacao}</td>
                    <td className="py-3 pr-3">{linha.sku || "—"}</td>
                    <td
                      className={
                        "py-3 pr-3 text-right font-semibold " +
                        (linha.estoque <= 0
                          ? "text-rose-700"
                          : linha.estoque <= limiteBaixo
                            ? "text-amber-700"
                            : "text-slate-800")
                      }
                    >
                      {linha.estoque}
                    </td>
                    <td className="py-3 pr-3 text-right">{moeda(linha.custo)}</td>
                    <td className="py-3 text-right font-semibold text-slate-900">{moeda(linha.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
