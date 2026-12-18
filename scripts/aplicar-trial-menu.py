#!/usr/bin/env python3
# Faz o menu e as telas do navegador tratarem o período de teste como Scale.
# Confere todos os trechos antes de gravar; se algum faltar, não altera nada.
import pathlib
import sys

PLANO = pathlib.Path("src/app/lib/usePlano.ts")
BOTAO = pathlib.Path("src/app/components/BotaoUpgrade.tsx")
FAIXA = pathlib.Path("src/app/components/FaixaTeste.tsx")

# (arquivo, antes, depois, marca de "já aplicado", quantas ocorrências de "antes")
TROCAS = [
    (PLANO, '  } else if (trialAtivo) {\n    plano = "pro";', '  } else if (trialAtivo) {\n    plano = "scale";', '  } else if (trialAtivo) {\n    plano = "scale";', 1),
    (PLANO, "    plano?: { id?: string };\n", "    plano?: { id?: string };\n    planoEscolhido?: string;\n", "planoEscolhido?: string;", 1),
    (PLANO, "const contratado = comoPlano(a?.plano?.id);", "const contratado = comoPlano(a?.planoEscolhido ?? a?.plano?.id);", "a?.planoEscolhido ??", 1),
    (BOTAO, "  if (!haPlanoAcima) return null;", '  if (!haPlanoAcima && assinatura.status !== "trialing") return null;', 'assinatura.status !== "trialing") return null;', 1),
    (BOTAO, "      UPGRADE\n    </Link>", '      {assinatura.status === "trialing" ? "ASSINAR" : "UPGRADE"}\n    </Link>', '"ASSINAR"', 1),
    (FAIXA, "Você está no período de teste ·", "Teste grátis com todos os recursos do Scale ·", "Teste grátis com todos os recursos do Scale", 2),
]

arquivos = {t[0] for t in TROCAS}

for arquivo in arquivos:
    if not arquivo.exists():
        sys.exit("ERRO: arquivo não encontrado: %s (rode na raiz do projeto)" % arquivo)

textos = {arquivo: arquivo.read_text(encoding="utf-8") for arquivo in arquivos}
feitas = 0

for arquivo, antes, depois, marca, vezes in TROCAS:
    if marca in textos[arquivo]:
        continue
    if textos[arquivo].count(antes) != vezes:
        sys.exit("ERRO: trecho esperado não encontrado em %s. Nada foi alterado." % arquivo)
    textos[arquivo] = textos[arquivo].replace(antes, depois)
    feitas += 1

if feitas == 0:
    print("Tudo já estava aplicado. Nada a fazer.")
    sys.exit(0)

for arquivo, texto in textos.items():
    arquivo.write_text(texto, encoding="utf-8")

print("Aplicado: %d ajuste(s)." % feitas)
