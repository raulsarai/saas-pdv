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

// Com "loja", busca a marca daquela loja (sem usar o cache geral). Loja inexistente devolve null.
export async function buscarMarcaPublica(loja?: string): Promise<MarcaPublica | null> {
  const padrao: MarcaPublica = { tema: temaDeConfig(null), login: { ...configLoginPadrao } };

  try {
    const url = loja ? `/api/marca?loja=${encodeURIComponent(loja)}` : "/api/marca";
    const resposta = await fetch(url, { cache: "no-store" });

    if (loja && resposta.status === 404) return null;

    if (!resposta.ok) return loja ? padrao : carregarMarcaCache();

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

    if (!loja) salvarMarcaCache(marca);

    return marca;
  } catch {
    return loja ? padrao : carregarMarcaCache();
  }
}
