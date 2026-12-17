import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

const alvos = [
  ["src/app/components/KitDoProduto.tsx", "prod.kits"],
  ["src/app/components/InsumosDoProduto.tsx", "prod.insumos"],
  ["src/app/components/FornecedoresDoProduto.tsx", "prod.fornecedores"],
];

for (const [arquivo, recurso] of alvos) {
  if (!existsSync(arquivo)) {
    console.error("Arquivo não encontrado: " + arquivo);
    process.exit(1);
  }

  let texto = readFileSync(arquivo, "utf8");

  if (texto.includes("rotuloBloqueio")) {
    console.log("Já corrigido: " + arquivo);
    continue;
  }

  const cauda = /\n\nexport default function (\w+)\(props: ComponentProps<typeof \1Interno>\) \{[\s\S]*$/;
  const achou = texto.match(cauda);

  if (!achou) {
    console.error("Wrapper esperado não encontrado em " + arquivo + ". Nada foi alterado.");
    process.exit(1);
  }

  const nome = achou[1];

  texto = texto.replace(
    cauda,
    `

export default function ${nome}() {
  const { permite, carregando } = usePlano();

  if (carregando) return null;

  if (permite("${recurso}")) return <${nome}Interno />;

  return (
    <div className="relative">
      <span className="absolute right-3 top-3 z-10 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white shadow">
        {rotuloBloqueio("${recurso}")}
      </span>
      <div
        inert
        aria-disabled="true"
        className="pointer-events-none select-none opacity-50 grayscale"
      >
        <${nome}Interno />
      </div>
    </div>
  );
}
`,
  );

  texto = texto
    .replace('import type { ComponentProps } from "react";\n', "")
    .replace('import BloqueioPlano from "./BloqueioPlano";', 'import { rotuloBloqueio } from "../lib/planos";');

  copyFileSync(arquivo, arquivo + ".bak-fase5b");
  writeFileSync(arquivo, texto);
  console.log("Corrigido: " + arquivo);
}
