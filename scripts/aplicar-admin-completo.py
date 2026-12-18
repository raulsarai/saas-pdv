#!/usr/bin/env python3
# Liga o modo suporte (somente leitura) na API e o menu de navegação no painel /admin.
# Confere cada trecho antes de gravar; se algum faltar, não altera nada.
import pathlib
import sys

WITH_AUTH = pathlib.Path("src/server/http/with-auth.ts")
ADMIN = pathlib.Path("src/app/admin/page.tsx")

BLOCO_SUPORTE = """      let membership = memberships?.[0];
      let somenteLeitura = false;

      // Modo suporte: quem não é da loja, mas tem uma sessão de suporte ativa, entra somente para leitura.
      if (!membership && !memberError) {
        const { data: sessaoSuporte } = await supabase.rpc('suporte_sessao_ativa');
        const sessao = Array.isArray(sessaoSuporte) ? sessaoSuporte[0] : sessaoSuporte;

        if (sessao?.tenant_id) {
          membership = { tenant_id: sessao.tenant_id, role: 'owner' };
          somenteLeitura = true;
        }
      }

      if (somenteLeitura && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        throw new ApiError(
          403,
          'SUPPORT_READ_ONLY',
          'Modo suporte: somente leitura. Encerre o modo suporte para voltar ao painel.'
        );
      }
"""

TROCAS = [
    (WITH_AUTH,
     "      const membership = memberships?.[0];\n",
     BLOCO_SUPORTE,
     "let somenteLeitura = false;"),
    (WITH_AUTH,
     "      await exigirEstagioDaRota(req.method, req.nextUrl.pathname, membership.tenant_id);\n",
     "      if (!somenteLeitura) await exigirEstagioDaRota(req.method, req.nextUrl.pathname, membership.tenant_id);\n",
     "if (!somenteLeitura) await exigirEstagioDaRota"),
    (ADMIN,
     'import Link from "next/link";',
     'import Link from "next/link";\nimport AdminNav from "./AdminNav";',
     'import AdminNav from'),
    (ADMIN,
     "        </header>\n",
     "        </header>\n\n        <AdminNav />\n",
     "<AdminNav />"),
]

arquivos = {t[0] for t in TROCAS}

for arquivo in arquivos:
    if not arquivo.exists():
        sys.exit("ERRO: arquivo não encontrado: %s (rode na raiz do projeto)" % arquivo)

textos = {arquivo: arquivo.read_text(encoding="utf-8") for arquivo in arquivos}
feitas = 0

for arquivo, antes, depois, marca in TROCAS:
    if marca in textos[arquivo]:
        continue
    if textos[arquivo].count(antes) != 1:
        sys.exit("ERRO: trecho esperado não encontrado (ou repetido) em %s. Nada foi alterado." % arquivo)
    textos[arquivo] = textos[arquivo].replace(antes, depois, 1)
    feitas += 1

if feitas == 0:
    print("Tudo já estava aplicado. Nada a fazer.")
    sys.exit(0)

for arquivo, texto in textos.items():
    arquivo.write_text(texto, encoding="utf-8")

print("Aplicado: %d ajuste(s)." % feitas)
