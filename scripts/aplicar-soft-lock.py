#!/usr/bin/env python3
# Liga o bloqueio gradual por inadimplência nas rotas da API e adiciona o link "Cobrança" no painel.
# Confere cada trecho antes de gravar; se algum faltar, não altera nada.
import pathlib
import sys

WITH_AUTH = pathlib.Path("src/server/http/with-auth.ts")
ADMIN = pathlib.Path("src/app/admin/page.tsx")

BOTAO_ANTES = """          <button
            onClick={sair}
            className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/25"
          >
            Sair
          </button>
"""

BOTAO_DEPOIS = """          <div className="flex items-center gap-2">
            <Link
              href="/admin/cobranca"
              className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-purple-700 hover:bg-purple-50"
            >
              Cobrança
            </Link>
            <button
              onClick={sair}
              className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/25"
            >
              Sair
            </button>
          </div>
"""

TROCAS = [
    (WITH_AUTH,
     "import { exigirPlanoDaRota } from '@/server/modules/plan-guard';",
     "import { exigirPlanoDaRota } from '@/server/modules/plan-guard';\nimport { exigirEstagioDaRota } from '@/server/modules/cobranca-guard';",
     "exigirEstagioDaRota } from"),
    (WITH_AUTH,
     "      await exigirPlanoDaRota(req.method, req.nextUrl.pathname, membership.tenant_id);\n",
     "      await exigirPlanoDaRota(req.method, req.nextUrl.pathname, membership.tenant_id);\n      await exigirEstagioDaRota(req.method, req.nextUrl.pathname, membership.tenant_id);\n",
     "await exigirEstagioDaRota("),
    (ADMIN, BOTAO_ANTES, BOTAO_DEPOIS, 'href="/admin/cobranca"'),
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
