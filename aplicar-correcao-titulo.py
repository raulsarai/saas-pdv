#!/usr/bin/env python3
"""Remove o nome de loja fixo do titulo da aba no layout raiz do Next.js."""
import re
import shutil
from pathlib import Path

alvos = [
    Path("src/app/layout.tsx"),
    Path("src/app/layout.ts"),
    Path("app/layout.tsx"),
]

layout = next((p for p in alvos if p.exists()), None)

if layout is None:
    print("Nao encontrei o layout raiz (src/app/layout.tsx). Ajuste manualmente.")
    raise SystemExit(1)

original = layout.read_text(encoding="utf-8")
texto = original
mudancas = []

# 1) Template com nome de loja: "%s - Borracharia Willians" -> "%s"
def troca_template(m):
    mudancas.append(f'template: {m.group(1)!r} -> "%s"')
    return 'template: "%s",'

texto = re.sub(
    r'template:\s*(["\'])%s\s*-\s*[^"\']*\1\s*,?',
    lambda m: troca_template(m),
    texto,
)

# 2) Default com nome de loja dentro de metadata -> "Catalogo"
def troca_default(m):
    valor = m.group(2)
    if valor.lower() in {"catalogo", "catálogo", "catalog"}:
        return m.group(0)
    mudancas.append(f"default: {valor!r} -> 'Catalogo'")
    return f'{m.group(1)}"Catalogo",'

texto = re.sub(
    r'(default:\s*)(["\'])([^"\']+)\2\s*,?',
    lambda m: troca_default(m),
    texto,
) if 'default:' in texto else texto

if texto == original:
    print("Nenhum titulo fixo de loja encontrado no layout raiz.")
    print("Confira manualmente o bloco 'metadata' de", layout)
else:
    shutil.copy2(layout, layout.with_suffix(layout.suffix + ".bak"))
    layout.write_text(texto, encoding="utf-8")
    print(f"Layout ajustado: {layout}")
    print(f"Backup criado: {layout}.bak")
    for m in mudancas:
        print(" -", m)

print("\\nAgora adicione o generateMetadata na pagina do catalogo, conforme o arquivo de exemplo do zip.")
