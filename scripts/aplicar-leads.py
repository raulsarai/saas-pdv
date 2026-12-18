#!/usr/bin/env python3
# Liga o rastreio de origem dos leads: componente no layout, atribuição no cadastro e limpeza no cron.
# Confere cada trecho antes de gravar; se algum faltar, não altera nada.
import pathlib
import sys

LAYOUT = pathlib.Path("src/app/layout.tsx")
CADASTRO = pathlib.Path("src/app/api/public/cadastro/route.ts")
CRON = pathlib.Path("src/app/api/cron/billing/route.ts")

TROCAS = [
    (LAYOUT,
     'import ModalConfirmacao from "./components/ModalConfirmacao";',
     'import ModalConfirmacao from "./components/ModalConfirmacao";\nimport RastreadorLeads from "./components/RastreadorLeads";',
     "import RastreadorLeads from"),
    (LAYOUT,
     "<ModalConfirmacao />",
     "<ModalConfirmacao />\n        <RastreadorLeads />",
     "<RastreadorLeads />"),
    (CADASTRO,
     "import { TERMOS_VERSAO } from '@/app/lib/legal';",
     "import { TERMOS_VERSAO } from '@/app/lib/legal';\nimport { montarAtribuicao, registrarEventoCadastro } from '@/server/modules/leads-atribuicao';",
     "montarAtribuicao, registrarEventoCadastro"),
    (CADASTRO,
     "p_origem: dados.origem ?? {},",
     "p_origem: montarAtribuicao(req, dados.origem),",
     "p_origem: montarAtribuicao(req, dados.origem),"),
    (CADASTRO,
     "  return NextResponse.json({ ok: true, slug: resultado.slug }, { status: 201 });",
     "  await registrarEventoCadastro(req, admin, resultado.tenant_id, dados.plano);\n\n  return NextResponse.json({ ok: true, slug: resultado.slug }, { status: 201 });",
     "await registrarEventoCadastro("),
    (CRON,
     "  const snapshot = await admin.rpc('billing_snapshot_metricas');\n",
     "  const snapshot = await admin.rpc('billing_snapshot_metricas');\n  await admin.rpc('leads_limpar_eventos');\n",
     "leads_limpar_eventos"),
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
