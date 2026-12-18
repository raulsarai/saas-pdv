"use client";

import { useEffect, useState } from "react";

// Uso na tela: const novoLayout = useFlag("catalogo.novo-layout");
const VALIDADE_MS = 60_000;

let cache: { flags: string[]; em: number } | null = null;
let emAndamento: Promise<string[]> | null = null;

async function carregar(): Promise<string[]> {
  if (cache && Date.now() - cache.em < VALIDADE_MS) return cache.flags;

  if (!emAndamento) {
    emAndamento = fetch("/api/v1/flags", { cache: "no-store" })
      .then(async (resposta) => (resposta.ok ? ((await resposta.json()) as { flags: string[] }).flags : []))
      .catch(() => [] as string[])
      .then((flags) => {
        cache = { flags, em: Date.now() };
        emAndamento = null;

        return flags;
      });
  }

  return emAndamento;
}

export function useFlags() {
  const [flags, setFlags] = useState<string[]>(cache?.flags ?? []);

  useEffect(() => {
    let ativo = true;

    carregar().then((lista) => {
      if (ativo) setFlags(lista);
    });

    return () => {
      ativo = false;
    };
  }, []);

  return flags;
}

export function useFlag(chave: string) {
  return useFlags().includes(chave);
}
