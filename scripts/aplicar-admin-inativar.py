#!/usr/bin/env python3
# Loja inativa não entra no sistema: bloqueia na API e mostra mensagem no login.
# Confere cada trecho antes de gravar; se algum faltar, não altera nada.
import pathlib
import sys

GUARDA_API = pathlib.Path("src/server/http/with-auth.ts")
AUTH = pathlib.Path("src/app/lib/autenticacao.ts")

TROCAS = [
    (GUARDA_API,
     ".select('tenant_id, role')",
     ".select('tenant_id, role, tenants(inactive_at)')",
     "tenants(inactive_at)"),

    (GUARDA_API,
     "      const role = membership.role as MemberRole;\n",
     """      const role = membership.role as MemberRole;

      const lojaRelacionada = (
        membership as {
          tenants?: { inactive_at: string | null } | { inactive_at: string | null }[] | null;
        }
      ).tenants;
      const inativaEm = Array.isArray(lojaRelacionada)
        ? lojaRelacionada[0]?.inactive_at
        : lojaRelacionada?.inactive_at;

      if (inativaEm) {
        throw new ApiError(403, 'TENANT_INACTIVE', 'Esta conta está desativada. Fale com o suporte.');
      }
""",
     "TENANT_INACTIVE"),

    (AUTH,
     'const CHAVE_CONFIG = "beleza-config-v6";',
     'const CHAVE_CONFIG = "beleza-config-v6";\n\nlet lojaInativa = false;',
     "let lojaInativa = false;"),

    (AUTH,
     '    if (!resposta.ok) {\n      const plataforma = await fetch("/api/v1/auth/plataforma", { cache: "no-store" });',
     """    if (!resposta.ok) {
      const corpoErro = await resposta.clone().json().catch(() => null);

      if (corpoErro?.code === "TENANT_INACTIVE") {
        lojaInativa = true;
        return null;
      }

      const plataforma = await fetch("/api/v1/auth/plataforma", { cache: "no-store" });""",
     'corpoErro?.code === "TENANT_INACTIVE"'),

    (AUTH,
     "  const emailNormalizado = email.trim().toLowerCase();\n",
     "  const emailNormalizado = email.trim().toLowerCase();\n\n  lojaInativa = false;\n",
     "  lojaInativa = false;"),

    (AUTH,
     'return { ok: false, erro: "Usuário sem loja vinculada." };',
     'return {\n      ok: false,\n      erro: lojaInativa\n        ? "Esta conta está desativada. Fale com o suporte."\n        : "Usuário sem loja vinculada.",\n    };',
     "erro: lojaInativa"),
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
    if textos[arquivo].count(antes) != 1:
        sys.exit("ERRO: trecho esperado não encontrado (ou repetido) em %s. Nada foi alterado." % arquivo)
    textos[arquivo] = textos[arquivo].replace(antes, depois, 1)
    feitas += 1

if feitas == 0:
    print("Tudo já estava aplicado. Nada a fazer.")
    sys.exit(0)

for arquivo, texto in textos.items():
    arquivo.write_text(texto, encoding="utf-8")

print("Aplicado: %d ajuste(s)." % feitas)
