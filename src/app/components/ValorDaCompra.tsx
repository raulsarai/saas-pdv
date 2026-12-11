"use client";

import { useEffect, useState } from "react";
import { Campo } from "./ui";
import CampoNumero from "./CampoNumero";
import { useDados } from "../dados/DadosProvider";
import { brl, classeInput, quantidadeTotal } from "../lib/dominio";

type Modo = "total" | "unitario";

export default function ValorDaCompra() {
  const { produto, setProduto } = useDados();
  const quantidade = quantidadeTotal(produto);
  const [modo, setModo] = useState<Modo>("total");
  const [unitario, setUnitario] = useState(0);

  useEffect(() => {
    setModo("total");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produto.id, produto.variacoes[0]?.id]);

  useEffect(() => {
    if (modo !== "unitario") return;

    const total = Number((unitario * quantidade).toFixed(4));

    if (total !== produto.valorTotalCompra) {
      setProduto((atual) => ({ ...atual, valorTotalCompra: total }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo, unitario, quantidade]);

  function trocarModo(novo: Modo) {
    if (novo === modo) return;

    if (novo === "unitario") {
      setUnitario(quantidade > 0 ? Number((produto.valorTotalCompra / quantidade).toFixed(4)) : 0);
    }

    setModo(novo);
  }

  const botao = (ativo: boolean) =>
    "rounded-full px-4 py-1.5 text-sm font-semibold transition " +
    (ativo ? "bg-sky-600 text-white" : "text-slate-600 hover:text-slate-900");

  const porUnidade = quantidade > 0 ? produto.valorTotalCompra / quantidade : 0;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm font-medium text-slate-700">Valor da compra</p>
        <div className="flex rounded-full bg-slate-100 p-1">
          <button type="button" onClick={() => trocarModo("total")} className={botao(modo === "total")}>
            Informar valor total
          </button>
          <button type="button" onClick={() => trocarModo("unitario")} className={botao(modo === "unitario")}>
            Informar valor unitário
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {modo === "total" ? (
          <Campo rotulo="Valor total da compra (R$)">
            <CampoNumero
              valor={produto.valorTotalCompra}
              aoAlterar={(valor) => setProduto((atual) => ({ ...atual, valorTotalCompra: valor }))}
              className={classeInput}
            />
          </Campo>
        ) : (
          <Campo rotulo="Valor unitário (R$)">
            <CampoNumero valor={unitario} aoAlterar={setUnitario} className={classeInput} />
          </Campo>
        )}

        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
          <p className="text-xs text-sky-700">Quantidade (soma das variações)</p>
          <p className="text-lg font-bold text-sky-800">{quantidade} un.</p>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
          <p className="text-xs text-sky-700">
            {modo === "total" ? "Valor por unidade" : "Valor total da compra"}
          </p>
          <p className="text-lg font-bold text-sky-800">
            {brl.format(modo === "total" ? porUnidade : produto.valorTotalCompra)}
          </p>
        </div>
      </div>
    </div>
  );
}
