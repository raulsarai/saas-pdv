"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { brl } from "../lib/dominio";
import type { ItemCarrinho, Produto } from "../lib/dominio";

type Props = {
  carrinho: ItemCarrinho[];
  produtos: Produto[];
  desconto: number;
  vendedorId?: string;
  ativo: boolean;
};

type Resposta = {
  liberado: boolean;
  ativo?: boolean;
  isento?: boolean;
  total: number;
  base?: string;
  linhas?: { produto: string; percentual: number; base: number; valor: number }[];
};

export default function ComissaoVendedor({ carrinho, produtos, desconto, vendedorId, ativo }: Props) {
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState(false);
  const [aberto, setAberto] = useState(false);
  const ultimaChave = useRef("");

  const itens = useMemo(
    () =>
      carrinho
        .map((item) => {
          const produto = produtos.find((p) => p.id === item.produtoId);

          if (!produto) return null;

          return {
            variant_id: item.varianteId,
            modality: item.modalidade,
            quantity: item.quantidade,
            unit_price: item.precoPraticado,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null),
    [carrinho, produtos],
  );

  useEffect(() => {
    if (!ativo || itens.length === 0) {
      setDados(null);
      return;
    }

    const chave = JSON.stringify({ itens, desconto, vendedorId });

    if (chave === ultimaChave.current) return;

    ultimaChave.current = chave;
    let cancelado = false;

    const temporizador = setTimeout(async () => {
      try {
        const resposta = await fetch("/api/v1/commissions/simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ itens, desconto, vendedorId: vendedorId || null }),
        });

        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

        const corpo = (await resposta.json()) as Resposta;

        if (!cancelado) {
          setDados(corpo);
          setErro(false);
        }
      } catch {
        if (!cancelado) setErro(true);
      }
    }, 500);

    return () => {
      cancelado = true;
      clearTimeout(temporizador);
    };
  }, [ativo, itens, desconto, vendedorId]);

  if (!ativo) return null;

  if (erro) {
    return null;
  }

  if (!dados || !dados.liberado || dados.ativo === false) return null;

  if (dados.isento) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
        Proprietário isento de comissão nesta venda.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
      <button
        type="button"
        onClick={() => setAberto((atual) => !atual)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
          Sua comissão nesta venda
        </span>
        <span className="text-base font-bold text-emerald-900">{brl.format(Number(dados.total || 0))}</span>
      </button>

      {aberto && dados.linhas && dados.linhas.length > 0 ? (
        <div className="mt-2 space-y-1 border-t border-emerald-200 pt-2">
          {dados.linhas.map((linha, indice) => (
            <div key={`${linha.produto}-${indice}`} className="flex justify-between gap-2 text-xs text-emerald-900">
              <span className="truncate">
                {linha.produto} · {linha.percentual}%
              </span>
              <span className="font-semibold">{brl.format(linha.valor)}</span>
            </div>
          ))}
          {dados.base ? (
            <p className="pt-1 text-[10px] text-emerald-700">
              Base de cálculo: {dados.base === "profit" ? "lucro" : "faturamento"}.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
