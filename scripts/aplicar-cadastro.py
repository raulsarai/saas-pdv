#!/usr/bin/env python3
"""Libera /cadastro, /termos e /privacidade para visitantes sem login."""
import pathlib
import sys

ARQUIVO = pathlib.Path("src/app/components/GuardaLogin.tsx")
ANTES = '["/recuperar-senha", "/redefinir-senha"].includes(caminhoAtual)'
DEPOIS = '["/recuperar-senha", "/redefinir-senha", "/cadastro", "/termos", "/privacidade"].includes(caminhoAtual)'

if not ARQUIVO.exists():
    sys.exit("ERRO: rode este script na raiz do projeto (arquivo não encontrado: %s)" % ARQUIVO)

texto = ARQUIVO.read_text(encoding="utf-8")

if '"/cadastro"' in texto:
    print("GuardaLogin já libera /cadastro. Nada a fazer.")
    sys.exit(0)

if ANTES not in texto:
    sys.exit("ERRO: trecho esperado não encontrado em GuardaLogin.tsx. Nada foi alterado.")

ARQUIVO.write_text(texto.replace(ANTES, DEPOIS, 1), encoding="utf-8")
print("GuardaLogin atualizado: /cadastro, /termos e /privacidade agora são públicos.")
