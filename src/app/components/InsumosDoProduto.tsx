"use client";

import { Campo } from "./ui";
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

export default function InsumosDoProduto() {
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

      <select
        value=""
        disabled={disponiveis.length === 0}
        onChange={(evento) => {
          if (evento.target.value) adicionar(evento.target.value);
        }}
        className={`${classeInput} mt-3 w-full`}
      >
        <option value="">
          {!carregado
            ? "Carregando insumos..."
            : insumos.length === 0
              ? "Cadastre na aba Insumos"
              : disponiveis.length === 0
                ? "Todos os insumos já foram adicionados"
                : "+ Adicionar insumo"}
        </option>
        {disponiveis.map((item) => (
          <option key={item.id} value={item.id}>
            {item.nome} • {moeda(custoUnitarioInsumo(item))}/{item.unidade}
          </option>
        ))}
      </select>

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
