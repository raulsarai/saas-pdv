#!/usr/bin/env python3
from pathlib import Path
import sys
shell = Path("src/app/components/Shell.tsx")
if not shell.exists():
    sys.exit("Rode na raiz do projeto.")

t = shell.read_text(encoding="utf-8")
if "/configuracoes/whatsapp" not in t:
    alvo = '{ href: "/configuracoes/seguranca", label: "Segurança" },'
    novo = alvo + '\n      { href: "/configuracoes/whatsapp", label: "WhatsApp" },'
    if alvo not in t:
        sys.exit("Nao achei o grupo Administracao.")
    t = t.replace(alvo, novo, 1)
if "/clientes/inativos" not in t:
    alvo2 = '{ href: "/clientes", label: "Clientes" },'
    novo2 = alvo2 + '\n      { href: "/clientes/inativos", label: "Clientes inativos" },'
    if alvo2 in t:
        t = t.replace(alvo2, novo2, 1)
shell.write_text(t, encoding="utf-8")
print("Menu atualizado.")
