"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";
import { moduloDaRota } from "@/app/lib/permissoes";

export type MapaPermissoes = Record<string, { ver: boolean; editar: boolean }>;

let cache: MapaPermissoes | null = null;
let emAndamento: Promise<MapaPermissoes> | null = null;

async function buscar(): Promise<MapaPermissoes> {
  const { data, error } = await supabaseBrowser.rpc("minhas_permissoes");

  if (error) {
    throw new Error(error.message);
  }

  const mapa: MapaPermissoes = {};

  for (const linha of (data ?? []) as { modulo: string; ver: boolean; editar: boolean }[]) {
    mapa[linha.modulo] = { ver: linha.ver, editar: linha.editar };
  }

  return mapa;
}

async function carregarMapa(): Promise<MapaPermissoes> {
  if (cache) return cache;

  if (!emAndamento) {
    emAndamento = buscar()
      .then((mapa) => {
        cache = mapa;
        return mapa;
      })
      .finally(() => {
        emAndamento = null;
      });
  }

  return emAndamento;
}

export function usePermissoes() {
  const [mapa, setMapa] = useState<MapaPermissoes | null>(cache);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;

    carregarMapa()
      .then((resultado) => {
        if (ativo) setMapa(resultado);
      })
      .catch((falha: unknown) => {
        if (ativo) setErro(falha instanceof Error ? falha.message : "Falha ao carregar permissões");
      });

    return () => {
      ativo = false;
    };
  }, []);

  const pode = useCallback(
    (modulo: string, acao: "ver" | "editar" = "ver") => {
      if (!mapa) return false;
      return Boolean(mapa[modulo]?.[acao]);
    },
    [mapa],
  );

  const podeRota = useCallback(
    (caminho: string) => {
      const modulo = moduloDaRota(caminho);

      if (!modulo) return true;
      if (!mapa) return false;

      return Boolean(mapa[modulo]?.ver);
    },
    [mapa],
  );

  return { mapa, carregando: mapa === null && !erro, erro, pode, podeRota };
}
