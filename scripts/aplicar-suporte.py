#!/usr/bin/env python3
# Detalha o suporte por WhatsApp em cada plano.
# ListaPlano é usada na tela de assinatura (upgrade) e na escolha de plano do cadastro.
import pathlib
import sys

ARQUIVO = pathlib.Path("src/app/components/ListaPlano.tsx")
ANTES = '{id === "essencial" ? <li>Suporte por WhatsApp</li> : null}'
DEPOIS = '''<li className={id === "scale" ? "font-semibold text-purple-700" : undefined}>
          {id === "essencial"
            ? "Suporte por WhatsApp"
            : id === "pro"
              ? "Suporte por WhatsApp com prioridade"
              : "Suporte por WhatsApp com prioridade máxima: seu atendimento fura a fila"}
        </li>'''

if not ARQUIVO.exists():
    sys.exit("ERRO: rode este script na raiz do projeto (arquivo não encontrado: %s)" % ARQUIVO)

texto = ARQUIVO.read_text(encoding="utf-8")

if "prioridade máxima" in texto:
    print("ListaPlano já está atualizada. Nada a fazer.")
    sys.exit(0)

if ANTES not in texto:
    sys.exit("ERRO: trecho esperado não encontrado em ListaPlano.tsx. Nada foi alterado.")

ARQUIVO.write_text(texto.replace(ANTES, DEPOIS, 1), encoding="utf-8")
print("ListaPlano atualizada: suporte por WhatsApp com prioridade no Pro e prioridade máxima no Scale.")
