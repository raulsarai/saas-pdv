#!/usr/bin/env python3
# Faz o menu "Ações" das lojas abrir por cima do cartão (sem cortar nem exigir rolagem).
# Confere cada trecho antes de gravar; se algum faltar, não altera nada.
import pathlib
import sys

ADMIN = pathlib.Path("src/app/admin/page.tsx")

ESTADO_ANTES = "  const [menu, setMenu] = useState<string | null>(null);\n"

ESTADO_DEPOIS = """  const [menu, setMenu] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);

  useEffect(() => {
    if (!menu) return;

    const fechar = () => setMenu(null);
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setMenu(null);
    };

    window.addEventListener("resize", fechar);
    window.addEventListener("scroll", fechar, true);
    window.addEventListener("keydown", tecla);

    return () => {
      window.removeEventListener("resize", fechar);
      window.removeEventListener("scroll", fechar, true);
      window.removeEventListener("keydown", tecla);
    };
  }, [menu]);
"""

CLIQUE_ANTES = "onClick={() => setMenu(menu === cliente.tenant_id ? null : cliente.tenant_id)}"

CLIQUE_DEPOIS = """onClick={(evento) => {
                            if (menu === cliente.tenant_id) {
                              setMenu(null);
                              return;
                            }

                            const caixa = evento.currentTarget.getBoundingClientRect();
                            const cabeAbaixo = window.innerHeight - caixa.bottom > 380;

                            setMenuPos({
                              right: Math.max(8, window.innerWidth - caixa.right),
                              ...(cabeAbaixo
                                ? { top: caixa.bottom + 4 }
                                : { bottom: Math.max(8, window.innerHeight - caixa.top + 4) }),
                            });
                            setMenu(cliente.tenant_id);
                          }}"""

ABRE_ANTES = """                          <div className="absolute right-0 top-full z-20 mt-1 w-48 overflow-hidden rounded-xl bg-white py-1 shadow-xl ring-1 ring-slate-200">
"""

ABRE_DEPOIS = """                          <>
                          <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
                          <div
                            className="fixed z-50 w-52 overflow-y-auto rounded-xl bg-white py-1 shadow-xl ring-1 ring-slate-200"
                            style={menuPos ? { ...menuPos, maxHeight: "calc(100vh - 16px)" } : undefined}
                          >
"""

FECHA_ANTES = """                              Zerar dados da loja
                            </button>
                          </div>
                        ) : null}"""

FECHA_DEPOIS = """                              Zerar dados da loja
                            </button>
                          </div>
                          </>
                        ) : null}"""

TROCAS = [
    (ESTADO_ANTES, ESTADO_DEPOIS, "const [menuPos, setMenuPos]"),
    (CLIQUE_ANTES, CLIQUE_DEPOIS, "const caixa = evento.currentTarget.getBoundingClientRect();"),
    (ABRE_ANTES, ABRE_DEPOIS, '<div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />'),
    (FECHA_ANTES, FECHA_DEPOIS, "</div>\n                          </>\n                        ) : null}"),
]

if not ADMIN.exists():
    sys.exit("ERRO: arquivo não encontrado: %s (rode na raiz do projeto)" % ADMIN)

texto = ADMIN.read_text(encoding="utf-8")
feitas = 0

for antes, depois, marca in TROCAS:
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
