"use client";

import { useEffect, useState } from "react";
import { termosDoSegmento } from "./agendaSegmentos";
import type { TermosAgenda } from "./agendaSegmentos";

// Lê a terminologia configurada (Profissional, Cliente, Atendimento...) para usar nos rótulos
export function useAgendaTermos() {
  const [termos, setTermos] = useState<TermosAgenda>(() => termosDoSegmento("beleza"));

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/agenda/settings", { cache: "no-store" })
      .then((resposta) => resposta.json().catch(() => null))
      .then((corpo) => {
        if (!cancelado && corpo?.settings?.terms) setTermos(corpo.settings.terms as TermosAgenda);
      })
      .catch(() => undefined);

    return () => {
      cancelado = true;
    };
  }, []);

  return termos;
}
