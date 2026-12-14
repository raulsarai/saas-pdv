#!/usr/bin/env python3
from pathlib import Path
import sys

shell = Path("src/app/components/Shell.tsx")
if not shell.exists():
    sys.exit("Rode na raiz do projeto.")

t = shell.read_text(encoding="utf-8")
mudou = False

if "GuardaRota" not in t:
    t = t.replace(
        'import { useDados } from "../dados/DadosProvider";',
        'import { useDados } from "../dados/DadosProvider";\nimport GuardaRota from "./GuardaRota";\nimport { usePermissoes } from "../lib/usePermissoes";',
        1,
    )
    mudou = True

if "const { podeRota } = usePermissoes();" not in t:
    t = t.replace(
        "  const router = useRouter();",
        "  const router = useRouter();\n  const { podeRota } = usePermissoes();",
        1,
    )
    mudou = True

if "<GuardaRota>" not in t:
    t = t.replace("        {children}", "        <GuardaRota>{children}</GuardaRota>", 1)
    mudou = True

if "const itens = grupo.itens.filter" not in t:
    t = t.replace(
        "{grupos.map((grupo) => {",
        "{grupos.map((grupo) => {\n                  const itens = grupo.itens.filter((item) => podeRota(item.href));\n\n                  if (itens.length === 0) return null;",
        1,
    )
    t = t.replace("grupo.itens.some", "itens.some")
    t = t.replace("grupo.itens.map", "itens.map")
    mudou = True

if mudou:
    shell.write_text(t, encoding="utf-8")
    print("Shell.tsx atualizado: guarda de rota e menu filtrado.")
else:
    print("Shell.tsx já estava atualizado.")
