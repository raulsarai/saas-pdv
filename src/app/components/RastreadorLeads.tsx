"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Guarda de onde a pessoa veio (UTMs, referrer, ids de clique) e quem ela é (id anônimo do navegador),
// apenas nas páginas públicas de aquisição. Não coleta dados pessoais e respeita "Não rastrear".

const CAMINHOS = ["/", "/cadastro", "/escolher-plano", "/login", "/termos", "/privacidade"];
const COOKIE = "lumos_attr";
const DIAS = 90;
const UTMS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
const CLIQUES = ["gclid", "fbclid", "ttclid", "msclkid"];

type Toque = Record<string, string | null>;
type Atribuicao = { v: string; f: Toque; l: Toque; p: string };

function lerCookie(): Atribuicao | null {
  const par = document.cookie.split("; ").find((item) => item.startsWith(COOKIE + "="));

  if (!par) return null;

  try {
    return JSON.parse(decodeURIComponent(par.slice(COOKIE.length + 1))) as Atribuicao;
  } catch {
    return null;
  }
}

function gravarCookie(valor: Atribuicao) {
  const expira = new Date(Date.now() + DIAS * 86400000).toUTCString();

  document.cookie =
    COOKIE + "=" + encodeURIComponent(JSON.stringify(valor)) + "; path=/; expires=" + expira + "; SameSite=Lax";
}

function hostDoReferrer() {
  if (!document.referrer) return null;

  try {
    const host = new URL(document.referrer).hostname.replace(/^www\./, "");

    return host === window.location.hostname.replace(/^www\./, "") ? null : host;
  } catch {
    return null;
  }
}

function toqueAtual(): Toque {
  const consulta = new URLSearchParams(window.location.search);
  const toque: Toque = {};

  for (const chave of UTMS) toque[chave] = consulta.get(chave);

  const clique = CLIQUES.find((chave) => consulta.get(chave));

  toque.click_id = clique ? clique + ":" + String(consulta.get(clique)).slice(0, 40) : null;
  toque.referrer_host = hostDoReferrer();

  return toque;
}

function temOrigem(toque: Toque) {
  return Boolean(toque.utm_source || toque.click_id || toque.referrer_host);
}

function enviar(corpo: Record<string, unknown>) {
  fetch("/api/public/leads/evento", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
    keepalive: true,
  }).catch(() => undefined);
}

export default function RastreadorLeads() {
  const caminho = usePathname();

  useEffect(() => {
    const naoRastrear =
      navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;

    if (naoRastrear || !caminho || !CAMINHOS.includes(caminho)) return;

    const agora = toqueAtual();
    let atribuicao = lerCookie();

    if (!atribuicao) {
      atribuicao = { v: crypto.randomUUID().replace(/-/g, ""), f: agora, l: agora, p: caminho };
    } else if (temOrigem(agora)) {
      atribuicao.l = agora;
    }

    gravarCookie(atribuicao);

    const chaveSessao = "lumos_pv:" + caminho;

    if (!sessionStorage.getItem(chaveSessao)) {
      sessionStorage.setItem(chaveSessao, "1");

      enviar({
        visitorId: atribuicao.v,
        evento: caminho === "/escolher-plano" ? "plan_view" : "page_view",
        caminho,
        toque: temOrigem(agora) ? agora : atribuicao.f,
      });
    }

    if (caminho !== "/cadastro") return;

    const aoDigitar = (evento: Event) => {
      const alvo = evento.target as HTMLElement | null;

      if (!alvo || !["INPUT", "SELECT", "TEXTAREA"].includes(alvo.tagName)) return;

      document.removeEventListener("focusin", aoDigitar);

      if (sessionStorage.getItem("lumos_fs")) return;

      sessionStorage.setItem("lumos_fs", "1");

      enviar({ visitorId: atribuicao.v, evento: "form_start", caminho, toque: atribuicao.f });
    };

    document.addEventListener("focusin", aoDigitar);

    return () => document.removeEventListener("focusin", aoDigitar);
  }, [caminho]);

  return null;
}
