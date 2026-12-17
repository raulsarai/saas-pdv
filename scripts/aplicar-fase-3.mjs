import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function aplicar(arquivo, etapas, marcador) {
  if (!existsSync(arquivo)) {
    console.error("Arquivo não encontrado: " + arquivo);
    process.exit(1);
  }

  let texto = readFileSync(arquivo, "utf8");

  if (texto.includes(marcador)) {
    console.log("Já aplicado: " + arquivo);
    return;
  }

  for (const [nome, achar, trocar] of etapas) {
    const antes = texto;

    texto = texto.replace(achar, trocar);

    if (texto === antes) {
      console.error("Âncora não encontrada em " + arquivo + ": " + nome + ". Nada foi alterado.");
      process.exit(1);
    }
  }

  copyFileSync(arquivo, arquivo + ".bak-fase3");
  writeFileSync(arquivo, texto);
  console.log("Atualizado: " + arquivo);
}

aplicar(
  "src/app/(app)/pdv/page.tsx",
  [
    [
      "import",
      'import PedidosCatalogoPdv from "../../components/PedidosCatalogoPdv";',
      'import PedidosCatalogoPdv from "../../components/PedidosCatalogoPdv";\nimport { usePlano } from "../../lib/usePlano";',
    ],
    [
      "hook",
      /export default function PaginaPdv\(\) \{(\r?\n)/,
      "export default function PaginaPdv() {$1  const { permite, carregando: carregandoPlano } = usePlano();$1",
    ],
    [
      "modalidades",
      /(\r?\n)  const modalidade = itemPdv\.modalidade;/,
      '$1  const modalidadesPermitidas = modalidadesAtivas.filter(\n    (item) => item.valor !== "atacado" || permite("pdv.atacado"),\n  );\n  const modalidade = itemPdv.modalidade;\n\n  useEffect(() => {\n    if (!carregandoPlano && itemPdv.modalidade === "atacado" && !permite("pdv.atacado")) {\n      setItemPdv((atual) => ({ ...atual, modalidade: "varejo" }));\n    }\n  }, [carregandoPlano, itemPdv.modalidade, permite, setItemPdv]);',
    ],
    ["toggle-contagem", "{modalidadesAtivas.length > 1 ? (", "{modalidadesPermitidas.length > 1 ? ("],
    ["toggle-lista", "{modalidadesAtivas.map((item) => (", "{modalidadesPermitidas.map((item) => ("],
    [
      "pedidos",
      "<PedidosCatalogoPdv />",
      '{permite("pdv.pedidos_catalogo") ? <PedidosCatalogoPdv /> : null}',
    ],
    [
      "cliente-rapido",
      /<NovoClienteRapido(\r?\n)/,
      '<NovoClienteRapido$1          completo={permite("cli.completo")}$1',
    ],
  ],
  "modalidadesPermitidas",
);

aplicar(
  "src/app/components/NovoClienteRapido.tsx",
  [
    ["props", "  nomesExistentes: string[];", "  nomesExistentes: string[];\n  completo?: boolean;"],
    ["params", /export default function NovoClienteRapido\(\{(\r?\n)  nomesExistentes,/, "export default function NovoClienteRapido({$1  nomesExistentes,$1  completo = true,"],
    [
      "botao",
      /<button\s+type="button"\s+onClick=\{\(\) => setMaisDados[\s\S]*?<\/button>/,
      '{completo ? (\n            $&\n          ) : (\n            <p className="text-xs text-slate-500">\n              Cadastro completo (documento, endereço e nascimento) disponível no plano Pro.\n            </p>\n          )}',
    ],
    ["campos", "{maisDados ? (", "{completo && maisDados ? ("],
  ],
  "completo = true",
);

aplicar(
  "src/app/components/Shell.tsx",
  [
    ["import", 'import { usePermissoes } from "../lib/usePermissoes";', 'import { usePermissoes } from "../lib/usePermissoes";\nimport { usePlano } from "../lib/usePlano";'],
    ["hook", "const { podeRota } = usePermissoes();", "const { podeRota } = usePermissoes();\n  const { permite } = usePlano();"],
    [
      "impressao",
      "<ImpressaoCupom cupom={cupomAberto} config={config} />",
      '{permite("pdv.impressao_termica") ? (\n              <ImpressaoCupom cupom={cupomAberto} config={config} />\n            ) : (\n              <p className="mt-3 text-center text-xs text-slate-500">\n                Impressão térmica disponível no plano Pro\n              </p>\n            )}',
    ],
  ],
  "usePlano",
);
