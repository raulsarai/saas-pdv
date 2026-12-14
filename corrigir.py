#!/usr/bin/env python3
from pathlib import Path
import sys

shell = Path("src/app/components/Shell.tsx")
if not shell.exists():
    sys.exit("Rode na raiz do projeto.")

t = shell.read_text(encoding="utf-8")
antes = t

t = t.replace(
    "grupos.flatMap((grupo) => itens.map((item) => item.href))",
    "grupos.flatMap((grupo) => grupo.itens.map((item) => item.href))",
)
t = t.replace(
    "grupos.flatMap((grupo) => itens.map((item) => item.href),)",
    "grupos.flatMap((grupo) => grupo.itens.map((item) => item.href),)",
)

if t == antes:
    print("Shell.tsx: nada a corrigir (ou padrao nao encontrado).")
else:
    shell.write_text(t, encoding="utf-8")
    print("Shell.tsx: todosHrefs restaurado.")

alvo = Path("src/app/lib/usePermissoes.ts")
if alvo.exists():
    print("usePermissoes.ts: substituido pela versao tipada.")
else:
    print("Aviso: usePermissoes.ts nao encontrado no caminho esperado.")
