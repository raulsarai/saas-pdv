"use client";

import { useEffect as useEffectPlano } from "react";
import { usePlano } from "../lib/usePlano";
import { rotuloBloqueio } from "../lib/planos";

import { Campo } from "./ui";
import SelectBusca from "./SelectBusca";
import CampoNumero from "./CampoNumero";
import { useDados } from "../dados/DadosProvider";
import { useInsumos } from "../dados/InsumosProvider";
import { brl, classeInput, custoUnitarioInsumo } from "../lib/dominio";

function moeda(valor: number) {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

function InsumosDoProdutoInterno() {
  const { produto, setProduto } = useDados();
  const { insumos, permitido, carregado } = useInsumos();

  if (!permitido) return null;

  const consumos = produto.insumos ?? [];
  const usados = new Set(consumos.map((consumo) => consumo.insumoId));
  const disponiveis = insumos.filter((item) => item.ativo && !usados.has(item.id));

  const total = consumos.reduce((soma, consumo) => {
    const insumo = insumos.find((item) => item.id === consumo.insumoId);

    return soma + (insumo ? consumo.quantidade * custoUnitarioInsumo(insumo) : 0);
  }, 0);

  function adicionar(insumoId: string) {
    setProduto((atual) => ({
      ...atual,
      insumos: [...(atual.insumos ?? []), { insumoId, quantidade: 1 }],
    }));
  }

  function alterar(insumoId: string, quantidade: number) {
    setProduto((atual) => ({
      ...atual,
      insumos: (atual.insumos ?? []).map((consumo) =>
        consumo.insumoId === insumoId ? { ...consumo, quantidade } : consumo,
      ),
    }));
  }

  function remover(insumoId: string) {
    setProduto((atual) => ({
      ...atual,
      insumos: (atual.insumos ?? []).filter((consumo) => consumo.insumoId !== insumoId),
    }));
  }

  return (
    <div className="rounded-2xl border border-dashed border-sky-300 bg-sky-50/50 p-4">
      <p className="text-sm font-semibold text-slate-700">Insumos usados por unidade vendida</p>
      <p className="mt-1 text-xs text-slate-500">
        Embalagens, etiquetas e sacolas entram no custo unitário. Para itens de venda, use
        fração: 0,5 sacola por unidade quando cada sacola leva 2 itens.
      </p>

      <div className="mt-3 space-y-2">
        {consumos.map((consumo) => {
          const insumo = insumos.find((item) => item.id === consumo.insumoId);
          const custoLinha = insumo ? consumo.quantidade * custoUnitarioInsumo(insumo) : 0;

          return (
            <div
              key={consumo.insumoId}
              className="grid items-end gap-3 rounded-xl bg-white p-3 sm:grid-cols-[minmax(0,1fr)_120px_110px_auto]"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800">
                  {insumo?.nome ?? "Insumo removido"}
                </p>
                <p className="text-xs text-slate-500">
                  {insumo ? `${moeda(custoUnitarioInsumo(insumo))} por ${insumo.unidade}` : "—"}
                </p>
              </div>

              <Campo rotulo="Qtd. por unidade">
                <CampoNumero
                  valor={consumo.quantidade}
                  aoAlterar={(valor) => alterar(consumo.insumoId, valor)}
                  className={classeInput}
                />
              </Campo>

              <div className="text-right">
                <p className="text-xs text-slate-500">Custo</p>
                <p className="text-sm font-semibold text-slate-800">{moeda(custoLinha)}</p>
              </div>

              <button
                type="button"
                onClick={() => remover(consumo.insumoId)}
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
        aoAlterar={(valor) => adicionar(valor)}
        placeholder={
          !carregado
            ? "Carregando insumos..."
            : insumos.length === 0
              ? "Cadastre na aba Insumos"
              : disponiveis.length === 0
                ? "Todos os insumos já foram adicionados"
                : "+ Adicionar insumo"
        }
        opcoes={disponiveis.map((item) => ({
          valor: item.id,
          rotulo:
            item.nome + " • " + moeda(custoUnitarioInsumo(item)) + "/" + item.unidade,
        }))}
      />

      <p className="mt-3 text-sm font-medium text-sky-800">
        Insumos por unidade: <span className="font-bold">{brl.format(total)}</span>
        <span className="text-xs font-normal text-sky-700">
          {" "}
          (somados ao custo unitário real)
        </span>
      </p>
    </div>
  );
}


export default function InsumosDoProduto() {
  const { permite, carregando } = usePlano();

  if (carregando) return null;

  if (permite("prod.insumos")) return <InsumosDoProdutoInterno />;

  return (
    <div className="relative">
      <span className="absolute right-3 top-3 z-10 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white shadow">
        {rotuloBloqueio("prod.insumos")}
      </span>
      <div
        inert
        aria-disabled="true"
        className="pointer-events-none select-none opacity-50 grayscale"
      >
        <InsumosDoProdutoInterno />
      </div>
    </div>
  );
}
