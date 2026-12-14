#!/usr/bin/env python3
from pathlib import Path
import re, sys

raiz = Path(__file__).resolve().parent
shell = raiz / "src/app/components/Shell.tsx"
dash = raiz / "src/app/(app)/dashboard/page.tsx"

if not shell.exists():
    sys.exit("Execute este script na raiz do projeto (Shell.tsx nao encontrado).")

texto = shell.read_text(encoding="utf-8")

if "/reposicao" not in texto:
    alvo = '{ href: "/configuracoes/catalogo", label: "Catálogo online" },'
    novo = alvo + '\n      { href: "/reposicao", label: "Reposição" },'
    if alvo not in texto:
        sys.exit("Nao achei o grupo Cadastros no Shell.tsx.")
    texto = texto.replace(alvo, novo, 1)
    shell.write_text(texto, encoding="utf-8")
    print("Menu: item Reposição adicionado.")
else:
    print("Menu: já estava configurado.")

if dash.exists():
    d = dash.read_text(encoding="utf-8")

    if "EstoqueMinimo" not in d:
        d = d.replace(
            'import PainelPromocoes from "../../components/PainelPromocoes";',
            'import PainelPromocoes from "../../components/PainelPromocoes";\nimport EstoqueMinimo from "../../components/EstoqueMinimo";',
            1,
        )
        d = d.replace(
            '        <PainelPromocoes />',
            '        <EstoqueMinimo />\n\n        <PainelPromocoes />',
            1,
        )
        dash.write_text(d, encoding="utf-8")
        print("Dashboard: bloco Estoque minimo inserido.")
    else:
        print("Dashboard: já estava atualizado.")
else:
    print("Aviso: dashboard nao encontrado, pulei essa etapa.")
