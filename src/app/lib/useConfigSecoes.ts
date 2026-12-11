"use client";

import { useEffect, useState } from "react";

export type EstadoConfig = {
  sujas: string[];
  salvando: string | null;
  erro: string;
};

const vazio: EstadoConfig = { sujas: [], salvando: null, erro: "" };

export function useEstadoConfig() {
  const [estado, setEstado] = useState<EstadoConfig>(vazio);

  useEffect(() => {
    const janela = window as Window & { __configEstado?: EstadoConfig };

    if (janela.__configEstado) setEstado(janela.__configEstado);

    function aoMudar(evento: Event) {
      setEstado((evento as CustomEvent<EstadoConfig>).detail);
    }

    window.addEventListener("config-estado", aoMudar);

    return () => window.removeEventListener("config-estado", aoMudar);
  }, []);

  const temPendencias = estado.sujas.length > 0;

  useEffect(() => {
    if (!temPendencias) return;

    function avisar(evento: BeforeUnloadEvent) {
      evento.preventDefault();
    }

    window.addEventListener("beforeunload", avisar);

    return () => window.removeEventListener("beforeunload", avisar);
  }, [temPendencias]);

  return estado;
}

export function salvarSecaoConfig(secao: string) {
  window.dispatchEvent(new CustomEvent("config-salvar-secao", { detail: secao }));
}
