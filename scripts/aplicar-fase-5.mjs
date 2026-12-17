import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(arquivo) {
  if (!existsSync(arquivo)) {
    console.error("Arquivo não encontrado: " + arquivo);
    process.exit(1);
  }

  return readFileSync(arquivo, "utf8");
}

function gravar(arquivo, texto) {
  copyFileSync(arquivo, arquivo + ".bak-fase5");
  writeFileSync(arquivo, texto);
  console.log("Atualizado: " + arquivo);
}

function envolver(arquivo, recurso, modo) {
  let texto = ler(arquivo);

  if (texto.includes("Interno(")) {
    console.log("Já aplicado: " + arquivo);
    return;
  }

  const achou = texto.match(/export default function (\w+)\s*\(/);

  if (!achou || !/^"use client";/.test(texto)) {
    console.error("Estrutura inesperada em " + arquivo + ". Nada foi alterado.");
    process.exit(1);
  }

  const nome = achou[1];

  texto = texto.replace(/export default function (\w+)\s*\(/, "function $1Interno(");
  texto = texto.replace(
    /^"use client";\r?\n/,
    '"use client";\n\nimport type { ComponentProps } from "react";\nimport { useEffect as useEffectPlano } from "react";\nimport { usePlano } from "../lib/usePlano";\nimport BloqueioPlano from "./BloqueioPlano";\n',
  );

  if (modo === "recorte") {
    texto += `

export default function ${nome}(props: ComponentProps<typeof ${nome}Interno>) {
  const { permite, carregando } = usePlano();
  const liberado = permite("${recurso}");
  const { origem, aoConfirmar } = props;

  useEffectPlano(() => {
    if (!carregando && !liberado) aoConfirmar(origem);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carregando, liberado, origem]);

  if (carregando || !liberado) return null;

  return <${nome}Interno {...props} />;
}
`;
  } else {
    texto += `

export default function ${nome}(props: ComponentProps<typeof ${nome}Interno>) {
  const { permite, carregando } = usePlano();

  if (carregando) return null;

  if (!permite("${recurso}")) return <BloqueioPlano recurso="${recurso}" compacto />;

  return <${nome}Interno {...props} />;
}
`;
  }

  gravar(arquivo, texto);
}

envolver("src/app/components/KitDoProduto.tsx", "prod.kits", "bloco");
envolver("src/app/components/InsumosDoProduto.tsx", "prod.insumos", "bloco");
envolver("src/app/components/FornecedoresDoProduto.tsx", "prod.fornecedores", "bloco");
envolver("src/app/components/EditorRecorte.tsx", "prod.recorte", "recorte");

const galeria = "src/app/components/GaleriaDoProduto.tsx";
let g = ler(galeria);

if (g.includes("LIMITES.fotosPorProduto")) {
  console.log("Já aplicado: " + galeria);
} else {
  const etapas = [
    ["constante", "const MAXIMO_TOTAL = 8;\n", ""],
    [
      "import",
      'import { useDados } from "../dados/DadosProvider";',
      'import { useDados } from "../dados/DadosProvider";\nimport { usePlano } from "../lib/usePlano";\nimport { LIMITES } from "../lib/planos";',
    ],
    [
      "limite",
      "const { produto, setProduto, ativo } = useDados();",
      "const { produto, setProduto, ativo } = useDados();\n  const { plano } = usePlano();\n  const MAXIMO_TOTAL: number = LIMITES.fotosPorProduto[plano];",
    ],
  ];

  for (const [rotulo, achar, trocar] of etapas) {
    if (!g.includes(achar)) {
      console.error("Âncora não encontrada em " + galeria + ": " + rotulo + ". Nada foi alterado.");
      process.exit(1);
    }

    g = g.replace(achar, trocar);
  }

  gravar(galeria, g);
}

const produtos = "src/app/(app)/produtos/page.tsx";
let p = ler(produtos);

if (p.includes("prod.atacado")) {
  console.log("Já aplicado: " + produtos);
} else {
  if (!p.includes("atacadoAtivo,")) {
    console.error("Âncora de atacadoAtivo não encontrada. Nada foi alterado.");
    process.exit(1);
  }

  p = p.replace(
    'import { useDados } from "../../dados/DadosProvider";',
    'import { useDados } from "../../dados/DadosProvider";\nimport { usePlano } from "../../lib/usePlano";',
  );

  p = p.replace(
    "  } = useDados();",
    '  } = useDados();\n\n  const { permite: permitePlano } = usePlano();\n  const atacadoLiberado = atacadoAtivo && permitePlano("prod.atacado");',
  );

  // troca somente as referências de exibição, preservando a desestruturação
  p = p.replace(/atacadoAtivo \?/g, "atacadoLiberado ?");

  gravar(produtos, p);
}
