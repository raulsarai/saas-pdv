"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";
import { libera, type Plano, type Recurso } from "@/app/lib/planos";

type Estado = { plano: Plano; contratado: Plano; trial: boolean; trialFim: string | null };

let cache: Estado | null = null;
let emAndamento: Promise<Estado> | null = null;

async function buscar(): Promise<Estado> {
  const { data, error } = await supabaseBrowser.rpc("meu_plano");

  if (error) throw new Error(error.message);

  const corpo = (data ?? {}) as Partial<Estado>;

  return {
    plano: (corpo.plano as Plano) ?? "essencial",
    contratado: (corpo.contratado as Plano) ?? "essencial",
    trial: Boolean(corpo.trial),
    trialFim: corpo.trialFim ?? null,
  };
}

async function carregar(): Promise<Estado> {
  if (cache) return cache;

  if (!emAndamento) {
    emAndamento = buscar()
      .then((estado) => {
        cache = estado;
        return estado;
      })
      .finally(() => {
        emAndamento = null;
      });
  }

  return emAndamento;
}

export function usePlano() {
  const [estado, setEstado] = useState<Estado | null>(cache);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;

    carregar()
      .then((resultado) => {
        if (ativo) setEstado(resultado);
      })
      .catch((falha: unknown) => {
        if (ativo) setErro(falha instanceof Error ? falha.message : "Falha ao carregar o plano");
      });

    return () => {
      ativo = false;
    };
  }, []);

  const acesso: Plano = estado?.plano ?? "essencial";

  const permite = useCallback((recurso: Recurso) => libera(acesso, recurso), [acesso]);

  return {
    plano: acesso,
    contratado: estado?.contratado ?? "essencial",
    trial: estado?.trial ?? false,
    trialFim: estado?.trialFim ?? null,
    carregando: estado === null && !erro,
    erro,
    permite,
  };
}
