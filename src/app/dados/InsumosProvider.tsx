"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { registrarInsumos } from "../lib/dominio";
import type { Insumo } from "../lib/dominio";

type ContextoInsumos = {
  insumos: Insumo[];
  setInsumos: Dispatch<SetStateAction<Insumo[]>>;
  carregado: boolean;
  permitido: boolean;
};

const Contexto = createContext<ContextoInsumos | null>(null);

export function useInsumos() {
  const contexto = useContext(Contexto);

  if (!contexto) throw new Error("useInsumos precisa estar dentro do InsumosProvider");

  return contexto;
}

type JanelaInsumos = Window & {
  __insumosFila?: Promise<void>;
  __salvarEstadoInsumos?: { pendencias: string[]; salvando: boolean; erro: string };
};

export function InsumosProvider({ children }: { children: ReactNode }) {
  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [carregouOk, setCarregouOk] = useState(false);
  const [permitido, setPermitido] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [tick, setTick] = useState(0);

  const enviado = useRef("[]");
  const insumosRef = useRef<Insumo[]>([]);
  const pendenteRef = useRef(false);

  registrarInsumos(permitido && carregouOk ? insumos : null);

  useEffect(() => {
    insumosRef.current = insumos;
  }, [insumos]);

  useEffect(() => {
    let cancelado = false;

    async function carregar() {
      try {
        const resposta = await fetch("/api/v1/materials", { cache: "no-store" });

        if (resposta.status === 403) {
          if (!cancelado) {
            setPermitido(false);
            setCarregado(true);
          }
          return;
        }

        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

        const dados = (await resposta.json()) as { insumos: Insumo[] };

        if (cancelado) return;

        enviado.current = JSON.stringify(dados.insumos);
        setInsumos(dados.insumos);
        setCarregouOk(true);
        setCarregado(true);
      } catch {
        if (!cancelado) {
          setErro("Não foi possível carregar os insumos do servidor.");
          setCarregado(true);
        }
      }
    }

    carregar();

    return () => {
      cancelado = true;
    };
  }, []);

  const pendente = useMemo(
    () => carregouOk && JSON.stringify(insumos) !== enviado.current,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [insumos, carregouOk, tick],
  );

  useEffect(() => {
    pendenteRef.current = pendente;
  }, [pendente]);

  useEffect(() => {
    const detalhe = { pendencias: pendente ? ["Insumos"] : [], salvando, erro };
    const janela = window as JanelaInsumos;

    janela.__salvarEstadoInsumos = detalhe;
    window.dispatchEvent(new CustomEvent("salvar-estado-insumos", { detail: detalhe }));
  }, [pendente, salvando, erro]);

  useEffect(() => {
    function aoSalvar() {
      if (!pendenteRef.current) return;

      const lista = insumosRef.current;
      const instantaneo = JSON.stringify(lista);

      setErro("");
      setSalvando(true);

      const promessa = fetch("/api/v1/materials", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ insumos: lista }),
      })
        .then(async (resposta) => {
          if (!resposta.ok) {
            const corpo = await resposta.json().catch(() => null);

            throw new Error(corpo?.message ?? `HTTP ${resposta.status}`);
          }

          enviado.current = instantaneo;
          setTick((atual) => atual + 1);
        })
        .catch((falha) => {
          setErro(
            `Não foi possível salvar os insumos: ${
              falha instanceof Error ? falha.message : "erro desconhecido"
            }`,
          );
        })
        .finally(() => setSalvando(false));

      (window as JanelaInsumos).__insumosFila = promessa;
    }

    window.addEventListener("salvar-alteracoes", aoSalvar);

    return () => window.removeEventListener("salvar-alteracoes", aoSalvar);
  }, []);

  const valor = useMemo(
    () => ({ insumos, setInsumos, carregado, permitido }),
    [insumos, carregado, permitido],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
