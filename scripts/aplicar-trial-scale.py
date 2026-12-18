#!/usr/bin/env python3
# Trial com todos os recursos do Scale: ajusta o servidor (plan-guard) e a tela de assinatura.
# Confere todos os trechos antes de gravar; se algum faltar, não altera nada.
import pathlib
import sys

GUARD = pathlib.Path("src/server/modules/plan-guard.ts")
PAGINA = pathlib.Path("src/app/(app)/configuracoes/assinatura/page.tsx")

TROCAS = [
    (
        GUARD,
        "return fim > agora ? 'pro' : 'essencial';",
        "return fim > agora ? 'scale' : 'essencial';",
        "return fim > agora ? 'scale' : 'essencial';",
    ),
    (
        PAGINA,
        "const atual = plano.id === assinatura.plano.id;",
        'const atual = assinatura.status !== "trialing" && plano.id === assinatura.plano.id;',
        'const atual = assinatura.status !== "trialing" && plano.id === assinatura.plano.id;',
    ),
    (
        PAGINA,
        'Plano atual: <span className="font-semibold text-slate-700">{assinatura.plano.nome}</span>',
        '{assinatura.status === "trialing" ? (\n                <>\n                  Período de teste com <span className="font-semibold text-slate-700">todos os recursos do Scale</span>\n                </>\n              ) : (\n                <>\n                  Plano atual: <span className="font-semibold text-slate-700">{assinatura.plano.nome}</span>\n                </>\n              )}',
        "Período de teste com",
    ),
]

for arquivo in {t[0] for t in TROCAS}:
    if not arquivo.exists():
        sys.exit("ERRO: arquivo não encontrado: %s (rode na raiz do projeto)" % arquivo)

textos = {arquivo: arquivo.read_text(encoding="utf-8") for arquivo in {t[0] for t in TROCAS}}
pendentes = []

for arquivo, antes, depois, marca in TROCAS:
    if marca in textos[arquivo]:
        continue
    if antes not in textos[arquivo]:
        sys.exit("ERRO: trecho esperado não encontrado em %s. Nada foi alterado." % arquivo)
    pendentes.append((arquivo, antes, depois))

if not pendentes:
    print("Tudo já estava aplicado. Nada a fazer.")
    sys.exit(0)

for arquivo, antes, depois in pendentes:
    textos[arquivo] = textos[arquivo].replace(antes, depois, 1)

for arquivo, texto in textos.items():
    arquivo.write_text(texto, encoding="utf-8")

print("Aplicado: %d ajuste(s)." % len(pendentes))
