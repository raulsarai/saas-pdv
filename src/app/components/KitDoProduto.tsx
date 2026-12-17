"use client";

import { useEffect as useEffectPlano } from "react";
import { usePlano } from "../lib/usePlano";
import { rotuloBloqueio } from "../lib/planos";

import { useState } from "react";
import { Campo } from "./ui";
import SelectBusca from "./SelectBusca";
import CampoNumero from "./CampoNumero";
import InsumosDoProduto from "./InsumosDoProduto";
import { useDados } from "../dados/DadosProvider";
import { brl, calcularCustoUnitario, classeInput, rotuloVariacao } from "../lib/dominio";
import type { ItemKit, Produto } from "../lib/dominio";

function KitDoProdutoInterno() {
  const { produto, setProduto, produtos, todosAtributos, atacadoAtivo } = useDados();
  const [descontoPct, setDescontoPct] = useState(0);
  const [descontoValor, setDescontoValor] = useState(0);

  const kit = produto.kit ?? [];
  const ehKit = Boolean(produto.ehKit);

  const opcoes = produtos
    .filter((item) => !item.ehKit && item.id !== produto.id)
    .flatMap((item) =>
      item.variacoes.map((variacao) => ({
        varianteId: variacao.id,
        produto: item,
        rotulo: `${item.nome} — ${rotuloVariacao(item, variacao, todosAtributos)}`,
        estoque: variacao.estoque,
      })),
    );

  const usados = new Set(kit.map((item) => item.varianteId));
  const disponiveis = opcoes.filter((opcao) => !usados.has(opcao.varianteId));

  function dadosDaVariante(varianteId: string) {
    return opcoes.find((opcao) => opcao.varianteId === varianteId);
  }

  const custoComponentes = kit.reduce((soma, item) => {
    const dados = dadosDaVariante(item.varianteId);

    return soma + (dados ? item.quantidade * calcularCustoUnitario(dados.produto) : 0);
  }, 0);

  const estoqueMaximo =
    kit.length === 0
      ? 0
      : Math.min(
          ...kit.map((item) =>
            Math.floor((dadosDaVariante(item.varianteId)?.estoque ?? 0) / item.quantidade),
          ),
        );

  function aplicar(lista: ItemKit[], manterEstoque = false) {
    const custo = lista.reduce((soma, item) => {
      const dados = dadosDaVariante(item.varianteId);

      return soma + (dados ? item.quantidade * calcularCustoUnitario(dados.produto) : 0);
    }, 0);

    const maximo =
      lista.length === 0
        ? 0
        : Math.min(
            ...lista.map((item) =>
              Math.floor((dadosDaVariante(item.varianteId)?.estoque ?? 0) / item.quantidade),
            ),
          );

    setProduto((atual) => {
      const atualEstoque = atual.variacoes[0]?.estoque ?? 0;
      const estoque = manterEstoque ? Math.min(atualEstoque, maximo) : maximo;

      return {
        ...atual,
        kit: lista,
        valorTotalCompra: Number(custo.toFixed(4)),
        variacoes: atual.variacoes.map((variacao, indice) =>
          indice === 0 ? { ...variacao, quantidade: 1, estoque } : variacao,
        ),
      };
    });
  }

  function definirEstoque(valor: number) {
    const limite = Math.max(0, Math.min(Math.round(valor), estoqueMaximo));

    setProduto((atual) => ({
      ...atual,
      variacoes: atual.variacoes.map((variacao, indice) =>
        indice === 0 ? { ...variacao, estoque: limite } : variacao,
      ),
    }));
  }

  function alternarKit(marcado: boolean) {
    setProduto((atual): Produto => {
      if (!marcado) return { ...atual, ehKit: false, kit: [] };

      const base = atual.variacoes[0];

      return {
        ...atual,
        ehKit: true,
        kit: atual.kit ?? [],
        tipoCompra: "unitario",
        freteTotal: 0,
        embalagemTotal: 0,
        variacoes: [{ ...base, valores: {}, quantidade: 1, estoque: 0 }],
      };
    });
  }

  const somaVarejo = kit.reduce(
    (soma, item) =>
      soma + item.quantidade * (dadosDaVariante(item.varianteId)?.produto.precoVendaVarejo ?? 0),
    0,
  );
  const somaAtacado = kit.reduce(
    (soma, item) =>
      soma + item.quantidade * (dadosDaVariante(item.varianteId)?.produto.precoVendaAtacado ?? 0),
    0,
  );

  const percentual = Math.min(Math.max(descontoPct, 0), 100);
  const valorFixo = Math.max(descontoValor, 0);

  function precoFinal(soma: number) {
    return Number(Math.max(0, soma * (1 - percentual / 100) - valorFixo).toFixed(2));
  }

  const finalVarejo = precoFinal(somaVarejo);
  const finalAtacado = precoFinal(somaAtacado);
  const economiaVarejo = Math.max(0, somaVarejo - finalVarejo);
  const economiaAtacado = Math.max(0, somaAtacado - finalAtacado);
  const descontoTotalPct = somaVarejo > 0 ? (economiaVarejo / somaVarejo) * 100 : 0;

  function aplicarPrecos() {
    setProduto((atual) => ({
      ...atual,
      precoVendaVarejo: finalVarejo,
      precoVendaAtacado: finalAtacado,
    }));
  }

  return (
    <div className="grid gap-3">
      <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700">
        <input
          type="checkbox"
          checked={ehKit}
          onChange={(evento) => alternarKit(evento.target.checked)}
          className="h-4 w-4 accent-purple-600"
        />
        Este produto é um kit (combo de outros produtos)
      </label>

      {ehKit ? (
        <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50/50 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-slate-700">Composição do kit</p>
              <p className="mt-1 text-xs text-slate-500">
                O estoque do kit é calculado pelos componentes e a venda baixa cada componente. Kits
                não podem conter outros kits.
              </p>
            </div>
            <p className="text-xs font-medium text-slate-500">
              {kit.length} {kit.length === 1 ? "componente" : "componentes"} • custo{" "}
              {brl.format(custoComponentes)}
            </p>
          </div>

          <div className="mt-3 space-y-2">
            {kit.map((item) => {
              const dados = dadosDaVariante(item.varianteId);

              return (
                <div
                  key={item.varianteId}
                  className="grid items-end gap-3 rounded-xl bg-white p-3 sm:grid-cols-[minmax(0,1fr)_110px_auto]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {dados?.rotulo ?? "Componente removido"}
                    </p>
                    <p className="text-xs text-slate-500">
                      Estoque: {dados?.estoque ?? 0} un.
                      {dados
                        ? ` • custo ${brl.format(calcularCustoUnitario(dados.produto))}`
                        : ""}
                    </p>
                  </div>

                  <Campo rotulo="Qtd. no kit">
                    <CampoNumero
                      valor={item.quantidade}
                      decimais={0}
                      aoAlterar={(valor) =>
                        aplicar(
                          kit.map((atual) =>
                            atual.varianteId === item.varianteId
                              ? { ...atual, quantidade: Math.max(1, Math.round(valor)) }
                              : atual,
                          ),
                          true,
                        )
                      }
                      className={classeInput}
                    />
                  </Campo>

                  <button
                    type="button"
                    onClick={() =>
                      aplicar(
                        kit.filter((atual) => atual.varianteId !== item.varianteId),
                        true,
                      )
                    }
                    className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                  >
                    Remover
                  </button>
                </div>
              );
            })}
          </div>

          <SelectBusca
            acao
            valor=""
            className="mt-3 w-full"
            desabilitado={disponiveis.length === 0}
            aoAlterar={(valor) => aplicar([...kit, { varianteId: valor, quantidade: 1 }], true)}
            placeholder={
              opcoes.length === 0
                ? "Cadastre produtos para montar o kit"
                : "+ Adicionar componente"
            }
            opcoes={disponiveis.map((opcao) => ({
              valor: opcao.varianteId,
              rotulo: opcao.rotulo + " (estoque " + opcao.estoque + ")",
            }))}
          />

          <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
            <div className="rounded-xl border border-amber-200 bg-white p-3">
              <p className="text-xs text-slate-500">Desconto do combo</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <Campo rotulo="Em %">
                  <CampoNumero valor={descontoPct} aoAlterar={setDescontoPct} className={classeInput} />
                </Campo>
                <Campo rotulo="Em R$">
                  <CampoNumero
                    valor={descontoValor}
                    aoAlterar={setDescontoValor}
                    className={classeInput}
                  />
                </Campo>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                O percentual incide sobre a soma dos componentes e o valor em reais é subtraído
                depois. Total de {descontoTotalPct.toFixed(1)}% de desconto no varejo.
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-white p-3">
              <p className="text-xs text-slate-500">Kits disponíveis</p>
              <CampoNumero
                valor={produto.variacoes[0]?.estoque ?? 0}
                aoAlterar={definirEstoque}
                decimais={0}
                className={`${classeInput} mt-2`}
              />
              <p className="mt-2 text-[11px] text-slate-500">
                Máximo pelos componentes: {estoqueMaximo} kit(s).
              </p>
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-amber-300 bg-white p-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Soma dos componentes: varejo {brl.format(somaVarejo)} • atacado{" "}
                  {brl.format(somaAtacado)}
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <p className="text-sm font-medium text-slate-600">Preço final do kit</p>
                  <p className="text-2xl font-bold text-amber-700">{brl.format(finalVarejo)}</p>
                  {atacadoAtivo ? (
                    <p className="text-sm font-semibold text-amber-700">
                      atacado {brl.format(finalAtacado)}
                    </p>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Economia de {brl.format(economiaVarejo)} no varejo
                  {atacadoAtivo ? ` e ${brl.format(economiaAtacado)} no atacado` : ""} em relação à
                  soma dos componentes.
                </p>
              </div>

              <button
                type="button"
                onClick={aplicarPrecos}
                disabled={kit.length === 0}
                className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
              >
                Usar este preço no kit
              </button>
            </div>

            <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="text-slate-500">Preço salvo no varejo</p>
                <p className="font-semibold text-slate-800">{brl.format(produto.precoVendaVarejo)}</p>
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="text-slate-500">Preço salvo no atacado</p>
                <p className="font-semibold text-slate-800">{brl.format(produto.precoVendaAtacado)}</p>
              </div>
            </div>
          </div>

          {produto.variacoes[0] ? (
            <div className="mt-3">
              <Campo rotulo="Código SKU do kit">
                <input
                  value={produto.variacoes[0].sku}
                  onChange={(evento) =>
                    setProduto((atual) => ({
                      ...atual,
                      variacoes: atual.variacoes.map((variacao, indice) =>
                        indice === 0 ? { ...variacao, sku: evento.target.value } : variacao,
                      ),
                    }))
                  }
                  className={classeInput}
                  placeholder="Opcional"
                />
              </Campo>
            </div>
          ) : null}

          <div className="mt-4">
            <InsumosDoProduto />
          </div>
        </div>
      ) : null}
    </div>
  );
}


export default function KitDoProduto() {
  const { permite, carregando } = usePlano();

  if (carregando) return null;

  if (permite("prod.kits")) return <KitDoProdutoInterno />;

  return (
    <div className="relative">
      <span className="absolute right-3 top-3 z-10 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white shadow">
        {rotuloBloqueio("prod.kits")}
      </span>
      <div
        inert
        aria-disabled="true"
        className="pointer-events-none select-none opacity-50 grayscale"
      >
        <KitDoProdutoInterno />
      </div>
    </div>
  );
}
