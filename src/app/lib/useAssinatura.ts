"use client";

import { useEffect, useState } from "react";

export type PlanoResumo = {
  id: string;
  nome: string;
  preco_mensal: number;
  preco_anual_mensal: number;
  limite_operadores: number | null;
  modulos: string[];
};

export type AssinaturaResumo = {
  plano: { id: string; nome: string };
  status: "trialing" | "active" | "past_due" | "canceled" | "exempt";
  trialFim: string | null;
  periodoFim: string | null;
  diasRestantes: number | null;
  regular: boolean;
};

export type DadosAssinatura = {
  assinatura: AssinaturaResumo;
  planos: PlanoResumo[];
  podeGerenciar: boolean;
};

const VALIDADE_MS = 60_000;

let cache: { dados: DadosAssinatura | null; em: number } | null = null;
let emAndamento: Promise<DadosAssinatura | null> | null = null;

function carregar(): Promise<DadosAssinatura | null> {
  if (cache && Date.now() - cache.em < VALIDADE_MS) {
    return Promise.resolve(cache.dados);
  }

  if (emAndamento) return emAndamento;

  emAndamento = fetch("/api/v1/billing", { cache: "no-store" })
    .then(async (resposta) =>
      resposta.ok ? ((await resposta.json()) as DadosAssinatura) : null,
    )
    .catch(() => null)
    .then((dados) => {
      cache = { dados, em: Date.now() };
      emAndamento = null;

      return dados;
    });

  return emAndamento;
}

export function limparCacheAssinatura() {
  cache = null;
}

export function useAssinatura() {
  const [dados, setDados] = useState<DadosAssinatura | null>(null);

  useEffect(() => {
    let ativo = true;

    carregar().then((resultado) => {
      if (ativo) setDados(resultado);
    });

    return () => {
      ativo = false;
    };
  }, []);

  return dados;
}
