#!/usr/bin/env python3
# Faz o login reconhecer o administrador da plataforma (conta sem loja).
# Confere cada trecho antes de gravar; se algum faltar, não altera nada.
import pathlib
import sys

AUTH = pathlib.Path("src/app/lib/autenticacao.ts")
GUARDA = pathlib.Path("src/app/components/GuardaLogin.tsx")
REDIR = pathlib.Path("src/app/login/RedirecionarLogin.tsx")

TROCAS = [
    (AUTH,
     "  lojaNome?: string;\n  criadaEm: number;",
     "  lojaNome?: string;\n  plataforma?: boolean;\n  criadaEm: number;",
     "plataforma?: boolean;"),

    (AUTH,
     '    const resposta = await fetch("/api/v1/auth/me", { cache: "no-store" });\n\n    if (!resposta.ok) return null;',
     '''    const resposta = await fetch("/api/v1/auth/me", { cache: "no-store" });

    if (!resposta.ok) {
      const plataforma = await fetch("/api/v1/auth/plataforma", { cache: "no-store" });

      if (!plataforma.ok) return null;

      return {
        email,
        nome: nomePadrao || email,
        tenantId: "",
        plataforma: true,
        criadaEm: Date.now(),
      };
    }''',
     "/api/v1/auth/plataforma"),

    (AUTH,
     "  if (!sessao || !sessao.tenantId) {",
     "  if (!sessao || (!sessao.tenantId && !sessao.plataforma)) {",
     "!sessao.tenantId && !sessao.plataforma"),

    (GUARDA,
     "      if (atual) {\n        try {\n          if (!localStorage.getItem(storageKeys.config)) await preaquecerConfig(atual.lojaNome);",
     "      if (atual && !atual.plataforma) {\n        try {\n          if (!localStorage.getItem(storageKeys.config)) await preaquecerConfig(atual.lojaNome);",
     "if (atual && !atual.plataforma) {"),

    (GUARDA,
     '''        aoEntrar={async (nova) => {
          // deixa as configurações da loja prontas e recarrega, sem mostrar o tema padrão
          await preaquecerConfig(nova.lojaNome);
          window.location.reload();
        }}''',
     '''        aoEntrar={async (nova) => {
          if (nova.plataforma) {
            window.location.assign("/admin");
            return;
          }

          // deixa as configurações da loja prontas e recarrega, sem mostrar o tema padrão
          await preaquecerConfig(nova.lojaNome);
          window.location.reload();
        }}''',
     'window.location.assign("/admin")'),

    (GUARDA,
     "{sessao?.email} • {identificarTenant()}",
     '{sessao?.email} • {sessao?.plataforma ? "Plataforma" : identificarTenant()}',
     'sessao?.plataforma ? "Plataforma"'),
]

arquivos = {t[0] for t in TROCAS}

for arquivo in arquivos:
    if not arquivo.exists():
        sys.exit("ERRO: arquivo não encontrado: %s (rode na raiz do projeto)" % arquivo)

textos = {arquivo: arquivo.read_text(encoding="utf-8") for arquivo in arquivos}
feitas = 0

for arquivo, antes, depois, marca in TROCAS:
    if marca in textos[arquivo]:
        continue
    if antes not in textos[arquivo]:
        sys.exit("ERRO: trecho esperado não encontrado em %s. Nada foi alterado." % arquivo)
    textos[arquivo] = textos[arquivo].replace(antes, depois, 1)
    feitas += 1

REDIR_NOVO = '''"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { carregarSessaoAsync } from "../lib/autenticacao";

export default function RedirecionarLogin() {
  const router = useRouter();

  useEffect(() => {
    const pedido = new URLSearchParams(window.location.search).get("next") ?? "";
    const seguro =
      pedido.startsWith("/") &&
      !pedido.startsWith("//") &&
      !pedido.startsWith("/login")
        ? pedido
        : "";

    if (seguro) {
      router.replace(seguro);
      return;
    }

    carregarSessaoAsync().then((sessao) => {
      router.replace(sessao?.plataforma ? "/admin" : "/dashboard");
    });
  }, [router]);

  return null;
}
'''

if not REDIR.exists():
    sys.exit("ERRO: arquivo não encontrado: %s" % REDIR)

if "sessao?.plataforma" not in REDIR.read_text(encoding="utf-8"):
    textos[REDIR] = REDIR_NOVO
    feitas += 1

if feitas == 0:
    print("Tudo já estava aplicado. Nada a fazer.")
    sys.exit(0)

for arquivo, texto in textos.items():
    arquivo.write_text(texto, encoding="utf-8")

print("Aplicado: %d ajuste(s)." % feitas)
