#!/usr/bin/env python3
# Liga as ações de plano, desconto e a página de cupons no painel /admin.
# Confere cada trecho antes de gravar; se algum faltar, não altera nada.
import pathlib
import sys

ADMIN = pathlib.Path("src/app/admin/page.tsx")

MENU_ANTES = """                            <div className="my-1 border-t border-slate-100" />
"""

MENU_DEPOIS = """                            <div className="my-1 border-t border-slate-100" />
                            <button
                              type="button"
                              onClick={() => {
                                setMenu(null);
                                setModalCobranca({ tipo: "plano", cliente });
                              }}
                              className="block w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Alterar plano
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenu(null);
                                setModalCobranca({ tipo: cliente.desconto_pct > 0 ? "remover" : "desconto", cliente });
                              }}
                              className="block w-full px-4 py-2 text-left text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                            >
                              {cliente.desconto_pct > 0 ? "Remover desconto" : "Aplicar desconto"}
                            </button>
                            <div className="my-1 border-t border-slate-100" />
"""

TROCAS = [
    (ADMIN,
     'import { encerrarSessao } from "@/app/lib/autenticacao";',
     'import { encerrarSessao } from "@/app/lib/autenticacao";\nimport AcaoCobranca from "./AcaoCobranca";',
     'import AcaoCobranca from'),
    (ADMIN,
     "  inativa_em: string | null;\n};\n\ntype Metricas",
     "  inativa_em: string | null;\n  desconto_pct: number;\n  desconto_ate: string | null;\n};\n\ntype Metricas",
     "desconto_ate: string | null;\n};\n\ntype Metricas"),
    (ADMIN,
     "  const [forcarModal, setForcarModal] = useState(false);\n",
     """  const [forcarModal, setForcarModal] = useState(false);
  const [modalCobranca, setModalCobranca] = useState<{
    tipo: "plano" | "desconto" | "remover";
    cliente: Cliente;
  } | null>(null);
""",
     "setModalCobranca] = useState"),
    (ADMIN, MENU_ANTES, MENU_DEPOIS, "Alterar plano\n                            </button>"),
    (ADMIN,
     '<td className="py-3 pr-3 text-slate-700">{nomePlano[cliente.plano] ?? cliente.plano}</td>',
     """<td className="py-3 pr-3 text-slate-700">
                        {nomePlano[cliente.plano] ?? cliente.plano}
                        {cliente.desconto_pct > 0 ? (
                          <p className="text-[11px] font-semibold text-emerald-700">-{cliente.desconto_pct}%</p>
                        ) : null}
                      </td>""",
     "-{cliente.desconto_pct}%"),
    (ADMIN,
     "      {modal ? (\n",
     """      {modalCobranca ? (
        <AcaoCobranca
          tipo={modalCobranca.tipo}
          cliente={modalCobranca.cliente}
          aoFechar={() => setModalCobranca(null)}
          aoConcluir={async (mensagem) => {
            setModalCobranca(null);
            setAviso(mensagem);
            await carregar();
          }}
        />
      ) : null}

      {modal ? (
""",
     "<AcaoCobranca\n          tipo="),
    (ADMIN,
     "              Cobrança\n            </Link>\n",
     """              Cobrança
            </Link>
            {dados.papel === "suporte" ? null : (
              <Link
                href="/admin/cupons"
                className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-purple-700 hover:bg-purple-50"
              >
                Cupons
              </Link>
            )}
""",
     'href="/admin/cupons"'),
]

if not ADMIN.exists():
    sys.exit("ERRO: arquivo não encontrado: %s (rode na raiz do projeto)" % ADMIN)

texto = ADMIN.read_text(encoding="utf-8")
feitas = 0

for _, antes, depois, marca in TROCAS:
    if marca in texto:
        continue
    if texto.count(antes) != 1:
        sys.exit("ERRO: trecho esperado não encontrado (ou repetido) em %s. Nada foi alterado." % ADMIN)
    texto = texto.replace(antes, depois, 1)
    feitas += 1

if feitas == 0:
    print("Tudo já estava aplicado. Nada a fazer.")
    sys.exit(0)

ADMIN.write_text(texto, encoding="utf-8")
print("Aplicado: %d ajuste(s)." % feitas)
