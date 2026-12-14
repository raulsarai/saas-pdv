"use client";

import { useEffect, useState } from "react";

export type LinhaVenda = {
  cupomId: string;
  produtoId: string;
  varianteId: string;
  nomeProduto: string;
  rotuloVariacao: string;
  sku: string;
  categoriaId?: string;
  quantidade: number;
  precoPraticado: number;
  custoUnitario: number;
  percEmbutidos: number;
  data: string;
};

type CupomResumo = { id: string; cortesia?: boolean };

// Linhas de venda líquidas de cancelamentos; uso interno (cortesia) fica separado
export function useVendas() {
  const [linhas, setLinhas] = useState<LinhaVenda[]>([]);
  const [cortesias, setCortesias] = useState<LinhaVenda[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/sales", { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível carregar as vendas.");
        if (cancelado) return;

        const ids = new Set(((corpo.cupons ?? []) as CupomResumo[]).filter((cupom) => cupom.cortesia).map((cupom) => cupom.id));
        const todas = (corpo.vendas ?? []) as LinhaVenda[];

        setLinhas(todas.filter((linha) => !ids.has(linha.cupomId)));
        setCortesias(todas.filter((linha) => ids.has(linha.cupomId)));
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

  return { linhas, cortesias, erro, carregando };
}
