"use client";

import { useState } from "react";
import { Campo } from "./ui";
import CampoNumero from "./CampoNumero";
import InsumosDoProduto from "./InsumosDoProduto";
import { useDados } from "../dados/DadosProvider";
import { brl, calcularCustoUnitario, classeInput, rotuloVariacao } from "../lib/dominio";
import type { ItemKit, Produto } from "../lib/dominio";

export default function KitDoProduto() {
  const { produto, setProduto, produtos, todosAtributos } = useDados();
  const [desconto, setDesconto] = useState(0);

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

  function aplicar(lista: ItemKit[]) {
    const custo = lista.reduce((soma, item) => {
      const dados = dadosDaVariante(item.varianteId);

      return soma + (dados ? item.quantidade * calcularCustoUnitario(dados.produto) : 0);
    }, 0);

    const estoque =
      lista.length === 0
        ? 0
        : Math.min(
            ...lista.map((item) =>
              Math.floor((dadosDaVariante(item.varianteId)?.estoque ?? 0) / item.quantidade),
            ),
          );

    setProduto((atual) => ({
      ...atual,
      kit: lista,
      valorTotalCompra: Number(custo.toFixed(4)),
      variacoes: atual.variacoes.map((variacao, indice) =>
        indice === 0 ? { ...variacao, quantidade: 1, estoque } : variacao,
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
    (soma, item) => soma + item.quantidade * (dadosDaVariante(item.varianteId)?.produto.precoVendaVarejo ?? 0),
    0,
  );
  const somaAtacado = kit.reduce(
    (soma, item) => soma + item.quantidade * (dadosDaVariante(item.varianteId)?.produto.precoVendaAtacado ?? 0),
    0,
  );

  function aplicarPrecos() {
    const fator = 1 - Math.min(Math.max(desconto, 0), 100) / 100;

    setProduto((atual) => ({
      ...atual,
      precoVendaVarejo: Number((somaVarejo * fator).toFixed(2)),
      precoVendaAtacado: Number((somaAtacado * fator).toFixed(2)),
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
          <p className="text-sm font-semibold text-slate-700">Composição do kit</p>
          <p className="mt-1 text-xs text-slate-500">
            O estoque do kit é calculado pelos componentes e a venda baixa cada componente. O custo
            é a soma dos componentes mais os insumos do kit. Kits não podem conter outros kits.
          </p>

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
                      {dados ? ` • custo ${brl.format(calcularCustoUnitario(dados.produto))}` : ""}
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
                        )
                      }
                      className={classeInput}
                    />
                  </Campo>

                  <button
                    type="button"
                    onClick={() => aplicar(kit.filter((atual) => atual.varianteId !== item.varianteId))}
                    className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                  >
                    Remover
                  </button>
                </div>
              );
            })}
          </div>

          <select
            value=""
            disabled={disponiveis.length === 0}
            onChange={(evento) => {
              if (evento.target.value) {
                aplicar([...kit, { varianteId: evento.target.value, quantidade: 1 }]);
              }
            }}
            className={`${classeInput} mt-3 w-full`}
          >
            <option value="">
              {opcoes.length === 0 ? "Cadastre produtos para montar o kit" : "+ Adicionar componente"}
            </option>
            {disponiveis.map((opcao) => (
              <option key={opcao.varianteId} value={opcao.varianteId}>
                {opcao.rotulo} (estoque {opcao.estoque})
              </option>
            ))}
          </select>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-amber-200 bg-white p-3">
              <p className="text-xs text-slate-500">Soma dos preços dos componentes</p>
              <p className="text-sm font-semibold text-slate-800">
                Varejo {brl.format(somaVarejo)} • Atacado {brl.format(somaAtacado)}
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-white p-3">
              <p className="text-xs text-slate-500">Estoque disponível do kit</p>
              <p className="text-sm font-semibold text-slate-800">
                {produto.variacoes[0]?.estoque ?? 0} kit(s)
              </p>
            </div>
          </div>

          <div className="mt-3 grid items-end gap-3 sm:grid-cols-[160px_auto]">
            <Campo rotulo="Desconto do combo (%)">
              <CampoNumero valor={desconto} aoAlterar={setDesconto} className={classeInput} />
            </Campo>
            <button
              type="button"
              onClick={aplicarPrecos}
              disabled={kit.length === 0}
              className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
            >
              Aplicar preços do kit
            </button>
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
