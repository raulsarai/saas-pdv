"use client";

import {
  brl,
  periodos,
} from "../../lib/dominio";
import { Miniatura, Card, BarraLista } from "../../components/ui";
import { useDados } from "../../dados/DadosProvider";
import PainelPromocoes from "../../components/PainelPromocoes";
import EstoqueMinimo from "../../components/EstoqueMinimo";
import PlanosTeste from "../../components/PlanosTeste";

export default function PaginaDashboard() {
  const {
    produtos,
    vendas,
    config,
    periodo,
    setPeriodo,
    indicadores,
    acaoVazia,
    descricaoPeriodo
  } = useDados();

  return (
      <section className="space-y-6">
        <PlanosTeste />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Visão geral
            </h2>
            <p className="text-xs text-slate-500">{descricaoPeriodo}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {periodos.map(([valor, rotulo]) => (
              <button
                key={valor}
                type="button"
                onClick={() => setPeriodo(valor)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                  periodo === valor
                    ? "bg-purple-600 text-white"
                    : "bg-white text-slate-700 hover:bg-slate-200"
                }`}
              >
                {rotulo}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card
            variante="principal"
            titulo="Faturamento"
            valor={brl.format(indicadores.faturamento)}
            descricao={`${indicadores.totalVendas} cupom(ns) no período`}
          />
          <Card
            variante="principal"
            titulo="Lucro líquido"
            valor={brl.format(indicadores.lucroLiquidoTotal)}
            destaque={
              indicadores.lucroLiquidoTotal >= 0 ? "positivo" : "negativo"
            }
            descricao="Depois de custos, taxas, impostos e custo fixo"
          />
          <Card
            variante="principal"
            titulo="Margem líquida"
            valor={`${indicadores.margemLiquida.toFixed(2)}%`}
            destaque={
              indicadores.margemLiquida >= 0 ? "positivo" : "negativo"
            }
            descricao="Lucro líquido dividido pelo faturamento"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Card
            variante="compacto"
            titulo="Ticket médio"
            valor={brl.format(indicadores.ticketMedio)}
          />
          <Card
            variante="compacto"
            titulo="Custo dos produtos vendidos"
            valor={brl.format(indicadores.custoTotal)}
          />
          <Card
            variante="compacto"
            titulo="Custos embutidos"
            valor={brl.format(indicadores.custosEmbutidosTotal)}
          />
          <Card
            variante="compacto"
            titulo="Lucro bruto"
            valor={brl.format(indicadores.lucroBrutoTotal)}
            destaque={
              indicadores.lucroBrutoTotal >= 0 ? "positivo" : "negativo"
            }
            descricao={`Margem bruta: ${indicadores.margemBruta.toFixed(2)}%`}
          />
          <Card
            variante="compacto"
            titulo="Valor em estoque (custo)"
            valor={brl.format(indicadores.valorEstoque)}
          />
          <Card
            variante="compacto"
            titulo="Unidades em estoque"
            valor={String(indicadores.unidadesEstoque)}
          />
        </div>

        <EstoqueMinimo />

        <PainelPromocoes />

        {config.comercial.metaMensal > 0 ? (
          <div className="rounded-3xl bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                Meta de faturamento do mês
              </h2>
              <span className="text-sm font-semibold text-slate-700">
                {brl.format(indicadores.faturamentoMes)} de{" "}
                {brl.format(config.comercial.metaMensal)}
              </span>
            </div>

            <div className="mt-4 h-4 rounded-full bg-slate-100">
              <div
                className="h-4 rounded-full bg-gradient-to-r from-fuchsia-500 to-purple-600"
                style={{
                  width: `${Math.min(
                    100,
                    (indicadores.faturamentoMes /
                      config.comercial.metaMensal) *
                      100,
                  )}%`,
                }}
              />
            </div>

            <p className="mt-2 text-xs text-slate-500">
              {Math.round(
                (indicadores.faturamentoMes / config.comercial.metaMensal) *
                  100,
              )}
              % da meta atingida.
            </p>
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              Faturamento por categoria
            </h2>
            <BarraLista
              itens={indicadores.listaCategorias}
              vazio="Registre vendas para visualizar este gráfico."
              acao={acaoVazia}
            />
          </div>

          <div className="rounded-3xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              Faturamento por subcategoria
            </h2>
            <BarraLista
              itens={indicadores.listaSubcategorias}
              vazio="Registre vendas para visualizar este gráfico."
              acao={acaoVazia}
            />
          </div>
        </div>

        {indicadores.listaAtributos.length > 0 ? (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {indicadores.listaAtributos.map((atributo) => (
              <div
                key={atributo.id}
                className="rounded-3xl bg-white p-6 shadow-sm"
              >
                <h2 className="text-lg font-bold text-slate-900">
                  Faturamento por {atributo.nome.toLowerCase()}
                </h2>
                <BarraLista itens={atributo.itens} vazio="Sem vendas." />
              </div>
            ))}
          </div>
        ) : null}

        {indicadores.listaEstoqueAtributos.length > 0 ? (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {indicadores.listaEstoqueAtributos.map((atributo) => (
              <div
                key={atributo.id}
                className="rounded-3xl bg-white p-6 shadow-sm"
              >
                <h2 className="text-lg font-bold text-slate-900">
                  Estoque por {atributo.nome.toLowerCase()}
                </h2>
                <div className="mt-4 flex flex-wrap gap-2">
                  {atributo.itens.map(([valorAtributo, quantidade]) => (
                    <span
                      key={valorAtributo}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        quantidade <= config.comercial.estoqueBaixo
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {valorAtributo}: {quantidade} un.
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {indicadores.listaFornecedoresVenda.length > 0 ||
        indicadores.listaFornecedoresCompra.length > 0 ? (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <div className="rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Faturamento por fornecedor
              </h2>
              <BarraLista
                itens={indicadores.listaFornecedoresVenda}
                vazio="Registre vendas para visualizar este gráfico."
              acao={acaoVazia}
              />
            </div>

            <div className="rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Investimento em compras por fornecedor
              </h2>
              <BarraLista
                itens={indicadores.listaFornecedoresCompra}
                vazio="Cadastre produtos com valores de compra."
              />
            </div>
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              Variações mais vendidas
            </h2>

            {indicadores.melhoresVariacoes.length === 0 ? (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <p className="text-sm text-slate-500">
                  Registre vendas para visualizar o ranking.
                </p>
                <button
                  type="button"
                  onClick={acaoVazia.aoClicar}
                  className="rounded-lg bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-100"
                >
                  {acaoVazia.rotulo}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {indicadores.melhoresVariacoes.map((item, indice) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Miniatura
                        src={item.imagem}
                        nome={item.nome}
                        className="h-12 w-12"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800">
                          {indice + 1}. {item.nome}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {item.rotulo}
                          {item.sku ? ` • SKU ${item.sku}` : ""} •{" "}
                          {item.quantidade} un.
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-semibold text-slate-800">
                        {brl.format(item.faturamento)}
                      </p>
                      <p
                        className={`text-xs font-semibold ${
                          item.lucro >= 0
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}
                      >
                        Lucro: {brl.format(item.lucro)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-3xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              Estoque baixo
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Variações com {config.comercial.estoqueBaixo} unidades ou
              menos.
            </p>

            {indicadores.estoqueBaixo.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                Nenhuma variação com estoque baixo.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {indicadores.estoqueBaixo.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Miniatura
                        src={item.imagem}
                        nome={item.nome}
                        className="h-12 w-12"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800">
                          {item.nome}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {item.rotulo}
                          {item.sku ? ` • SKU ${item.sku}` : ""}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                        item.estoque <= 0
                          ? "bg-rose-100 text-rose-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {item.estoque <= 0
                        ? "Esgotado"
                        : `${item.estoque} un.`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
  );
}
