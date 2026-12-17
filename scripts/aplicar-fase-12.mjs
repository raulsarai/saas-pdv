import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

const arquivo = "src/app/(app)/configuracoes/catalogo/page.tsx";

if (!existsSync(arquivo)) {
  console.error("Arquivo não encontrado: " + arquivo);
  process.exit(1);
}

let t = readFileSync(arquivo, "utf8");

if (t.includes("pedidosLiberado")) {
  console.log("Já aplicado: " + arquivo);
  process.exit(0);
}

const passos = [
  [
    "imports",
    /import \{ ImagemUpload \} from "\.\.\/\.\.\/\.\.\/components\/ui";/,
    (m) =>
      m +
      '\nimport EtiquetaPlano from "../../../components/EtiquetaPlano";\nimport { usePlano } from "../../../lib/usePlano";',
  ],
  [
    "classe",
    /(const caixa = "[^"]*";)/,
    (m) =>
      m +
      '\n\nconst bloqueioInterno =\n  "[&_label]:cursor-not-allowed [&_label]:opacity-60 [&_input:disabled]:cursor-not-allowed [&_input:disabled]:opacity-60";',
  ],
  [
    "hook",
    /export default function ConfiguracoesCatalogo\(\) \{/,
    () =>
      'export default function ConfiguracoesCatalogo() {\n  const { permite } = usePlano();\n  const pedidosLiberado = permite("catalogo.pedidos");\n  const whatsappLiberado = permite("catalogo.whatsapp");',
  ],
  [
    "pedidos",
    /(\{marcar\("ordersEnabled"[^\n]*\)\}\s*<label className=\{rotuloCampo\}>\s*Horas de reserva[\s\S]*?<\/label>)/,
    (m, bloco) =>
      '{!pedidosLiberado ? (\n            <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">\n              <EtiquetaPlano recurso="catalogo.pedidos" />\n              Pedidos online e reserva de estoque\n            </p>\n          ) : null}\n          <fieldset\n            disabled={!pedidosLiberado}\n            className={"contents " + (pedidosLiberado ? "" : bloqueioInterno)}\n          >\n            ' +
      bloco +
      "\n          </fieldset>",
  ],
  [
    "whatsapp",
    /(<h2 className="text-lg font-bold text-slate-900">Pedido pelo WhatsApp)(<\/h2>)(\s*)(<div className="mt-4 grid gap-3 sm:grid-cols-2">)([\s\S]*?)(\n\s*<\/div>\s*<\/section>\s*<div className="flex justify-end">)/,
    (m, a, fim, esp, abre, corpo) =>
      a +
      ' <EtiquetaPlano recurso="catalogo.whatsapp" className="ml-2 align-middle" />' +
      fim +
      esp +
      '<fieldset\n          disabled={!whatsappLiberado}\n          className={"min-w-0 border-0 p-0 " + (whatsappLiberado ? "" : bloqueioInterno)}\n        >\n        ' +
      abre +
      corpo +
      '\n        </div>\n        </fieldset>\n      </section>\n\n      <div className="flex justify-end">',
  ],
];

for (const [nome, padrao, troca] of passos) {
  if (!padrao.test(t)) {
    console.error("Âncora não encontrada em " + arquivo + ": " + nome + ". Nada foi alterado.");
    process.exit(1);
  }

  t = t.replace(padrao, troca);
}

copyFileSync(arquivo, arquivo + ".bak-fase12");
writeFileSync(arquivo, t);
console.log("Atualizado: " + arquivo);
