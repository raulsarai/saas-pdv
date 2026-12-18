"use client";

import { useCallback, useEffect, useState } from "react";
import { libera, type Plano, type Recurso } from "@/app/lib/planos";

type Status = "trialing" | "active" | "past_due" | "canceled" | "exempt";

type Resposta = {
  assinatura?: {
    plano?: { id?: string };
    planoEscolhido?: string;
    status?: Status;
    trialFim?: string | null;
    periodoFim?: string | null;
  };
};

type Estado = { plano: Plano; contratado: Plano; trial: boolean; trialFim: string | null };

const VALIDOS: Plano[] = ["essencial", "pro", "scale"];
const VALIDADE_MS = 60_000;

let cache: { estado: Estado; em: number } | null = null;
let emAndamento: Promise<Estado> | null = null;

function comoPlano(valor: unknown): Plano {
  return VALIDOS.includes(valor as Plano) ? (valor as Plano) : "essencial";
}

export function calcularEstado(dados: Resposta): Estado {
  const a = dados.assinatura;
  const contratado = comoPlano(a?.planoEscolhido ?? a?.plano?.id);
  const agora = Date.now();
  const trialAtivo =
    a?.status === "trialing" && a.trialFim ? new Date(a.trialFim).getTime() > agora : false;
  const cancelamentoVigente =
    a?.status === "canceled" && a.periodoFim ? new Date(a.periodoFim).getTime() > agora : false;

  let plano: Plano = "essencial";

  if (a?.status === "active" || a?.status === "exempt" || a?.status === "past_due") {
    plano = contratado;
  } else if (trialAtivo) {
    plano = "scale";
  } else if (cancelamentoVigente) {
    plano = contratado;
  }

  return { plano, contratado, trial: trialAtivo, trialFim: a?.trialFim ?? null };
}

async function buscar(): Promise<Estado> {
  const resposta = await fetch("/api/v1/billing", { cache: "no-store" });

  if (!resposta.ok) throw new Error("Falha ao carregar o plano");

  return calcularEstado((await resposta.json()) as Resposta);
}

async function carregar(): Promise<Estado> {
  if (cache && Date.now() - cache.em < VALIDADE_MS) return cache.estado;

  if (!emAndamento) {
    emAndamento = buscar()
      .then((estado) => {
        cache = { estado, em: Date.now() };
        return estado;
      })
      .finally(() => {
        emAndamento = null;
      });
  }

  return emAndamento;
}

export function usePlano() {
  const [estado, setEstado] = useState<Estado | null>(cache?.estado ?? null);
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
