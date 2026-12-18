#!/usr/bin/env python3
"""Libera as páginas públicas do cadastro para visitantes sem login."""
import pathlib
import sys

ARQUIVO = pathlib.Path("src/app/components/GuardaLogin.tsx")
FINAL = '["/recuperar-senha", "/redefinir-senha", "/cadastro", "/termos", "/privacidade", "/verificar-email"].includes(caminhoAtual)'
VERSAO_ANTERIOR = '["/recuperar-senha", "/redefinir-senha", "/cadastro", "/termos", "/privacidade"].includes(caminhoAtual)'
ORIGINAL = '["/recuperar-senha", "/redefinir-senha"].includes(caminhoAtual)'

if not ARQUIVO.exists():
    sys.exit("ERRO: rode este script na raiz do projeto (arquivo não encontrado: %s)" % ARQUIVO)

texto = ARQUIVO.read_text(encoding="utf-8")

if FINAL in texto:
    print("GuardaLogin já está atualizado. Nada a fazer.")
    sys.exit(0)

for antes in (VERSAO_ANTERIOR, ORIGINAL):
    if antes in texto:
        ARQUIVO.write_text(texto.replace(antes, FINAL, 1), encoding="utf-8")
        print("GuardaLogin atualizado: cadastro, termos, privacidade e verificar-email agora são públicos.")
        sys.exit(0)

sys.exit("ERRO: trecho esperado não encontrado em GuardaLogin.tsx. Nada foi alterado.")
