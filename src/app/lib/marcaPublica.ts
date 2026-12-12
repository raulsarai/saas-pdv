"use client";

import { configLoginPadrao } from "./configLogin";
import type { ConfigLogin } from "./configLogin";
import { temaDeConfig } from "./autenticacao";
import type { TemaLogin } from "./autenticacao";

export type MarcaPublica = {
  tema: TemaLogin;
  login: ConfigLogin;
};

const CHAVE = "beleza-marca-v1";

export function carregarMarcaCache(): MarcaPublica | null {
  if (typeof window === "undefined") return null;

  try {
    const bruto = localStorage.getItem(CHAVE);

    if (!bruto) return null;

    const dados = JSON.parse(bruto) as { tema?: TemaLogin; login?: Partial<ConfigLogin> };

    if (!dados?.tema) return null;

    return {
      tema: temaDeConfig({
        empresa: {
          nome: dados.tema.nome,
          slogan: dados.tema.slogan,
          logo: dados.tema.logo,
          telefone: dados.tema.telefone,
          email: dados.tema.email,
          site: dados.tema.site,
          instagram: dados.tema.instagram,
        },
        aparencia: {
          cores: dados.tema.cores,
          corTextoCampos: dados.tema.corTextoCampos,
          corFundo: dados.tema.corFundo,
          cabecalhoGradiente: dados.tema.cabecalhoGradiente,
          cantos: dados.tema.cantos,
        },
      }),
      login: { ...configLoginPadrao, ...(dados.login ?? {}) },
    };
  } catch {
    return null;
  }
}

function salvarMarcaCache(marca: MarcaPublica) {
  try {
    localStorage.setItem(
      CHAVE,
      JSON.stringify({
        tema: marca.tema,
        login: marca.login,
      }),
    );
  } catch {
    // Cache é opcional: sem ele, a próxima visita busca no servidor.
  }
}

export async function buscarMarcaPublica(): Promise<MarcaPublica | null> {
  try {
    const resposta = await fetch("/api/marca", { cache: "no-store" });

    if (!resposta.ok) return carregarMarcaCache();

    const dados = (await resposta.json()) as {
      empresa?: Record<string, unknown>;
      aparencia?: Record<string, unknown>;
      login?: Partial<ConfigLogin>;
    };

    const tema = temaDeConfig({
      empresa: dados.empresa as never,
      aparencia: dados.aparencia as never,
    });
    const login = { ...configLoginPadrao, ...(dados.login ?? {}) };
    const marca = { tema, login };

    salvarMarcaCache(marca);

    return marca;
  } catch {
    return carregarMarcaCache();
  }
}
