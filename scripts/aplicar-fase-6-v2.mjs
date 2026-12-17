import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(arquivo) {
  if (!existsSync(arquivo)) {
    console.error("Arquivo não encontrado: " + arquivo);
    process.exit(1);
  }

  return readFileSync(arquivo, "utf8");
}

function gravar(arquivo, texto, sufixo = ".bak-fase6v2") {
  if (!existsSync(arquivo + sufixo)) copyFileSync(arquivo, arquivo + sufixo);
  writeFileSync(arquivo, texto);
  console.log("Atualizado: " + arquivo);
}

function aplicar(texto, passos, arquivo) {
  for (const [nome, padrao, troca] of passos) {
    if (!padrao.test(texto)) {
      console.error("Âncora não encontrada em " + arquivo + ": " + nome + ". Nada foi alterado neste arquivo.");
      process.exit(1);
    }

    texto = texto.replace(padrao, troca);
  }

  return texto;
}

const rotuloMarketing = (m, classes) =>
  '<label className={"' + classes + '" + (podeMarketing ? "" : " cursor-not-allowed opacity-60")}>';

const passosNascimentoMarketing = [
  [
    "nascimento",
    /<Campo rotulo="Nascimento">([\s\S]*?)<\/Campo>/,
    (m, inner) => {
      let miolo = inner
        .replace('type="date"', 'type="date"\n                disabled={!podeNascimento}')
        .replace("className={classeInput + \" w-full\"}", 'className={classeInput + " w-full disabled:cursor-not-allowed disabled:opacity-50"}')
        .replace(/className=\{classeInput\}(?!\s*\+)/, 'className={classeInput + " disabled:cursor-not-allowed disabled:opacity-50"}')
        .replace(/\/>(\s*)$/, '/>\n              <EtiquetaPlano recurso="cli.nascimento" className="mt-1" />$1');

      return '<Campo rotulo="Nascimento">' + miolo + "</Campo>";
    },
  ],
  [
    "marketing label",
    /<label className="(flex items-start gap-3 rounded-2xl bg-slate-50 p-\d[^"]*)">/,
    (m, classes) => rotuloMarketing(m, classes),
  ],
  [
    "marketing checkbox",
    /checked=\{marketing\}/,
    () => "checked={marketing && podeMarketing}\n              disabled={!podeMarketing}",
  ],
  [
    "marketing etiqueta",
    /(Aceita receber promoções e novidades)(\s*<\/strong>)/,
    (m, a, b) => a + '\n                <EtiquetaPlano recurso="cli.marketing" className="ml-1.5 align-middle" />' + b,
  ],
];

// 1) planos.ts
const planos = "src/app/lib/planos.ts";
let p = ler(planos);
const antesPlanos = p;

if (!/"cli\.completo": \{ plano: "essencial"/.test(p)) {
  if (!/"cli\.completo": \{ plano: "\w+"/.test(p)) {
    console.error("cli.completo não encontrado em planos.ts. Nada foi alterado.");
    process.exit(1);
  }

  p = p.replace(/("cli\.completo": \{ plano: ")\w+(")/, "$1essencial$2");
}

const novos = [
  ["cli.nascimento", "Aniversário do cliente"],
  ["cli.marketing", "Consentimento de promoções e novidades"],
  ["cli.historico", "Histórico de compras do cliente"],
  ["cli.aniversariantes", "Aniversariantes"],
  ["cli.inativos", "Clientes inativos"],
  ["cli.fidelidade", "Fidelidade e cashback"],
];

for (const [chave, nome] of novos) {
  if (p.includes('"' + chave + '"')) continue;

  const uniao = /(\| "cli\.completo")/;
  const mapa = /(  "cli\.completo": \{[^\n]*\},\n)/;

  if (!uniao.test(p) || !mapa.test(p)) {
    console.error("Âncoras de cli.completo não encontradas em planos.ts. Nada foi alterado.");
    process.exit(1);
  }

  p = p.replace(uniao, '$1\n  | "' + chave + '"');
  p = p.replace(mapa, '$1  "' + chave + '": { plano: "pro", nome: "' + nome + '" },\n');
}

if (p !== antesPlanos) gravar(planos, p);
else console.log("Já aplicado: " + planos);

// 2) cadastro rápido do PDV
const rapido = "src/app/components/NovoClienteRapido.tsx";
let r = ler(rapido);

if (r.includes("podeNascimento")) {
  console.log("Já aplicado: " + rapido);
} else {
  r = aplicar(
    r,
    [
      [
        "imports",
        /import \{ Campo \} from "\.\/ui";/,
        () =>
          'import { Campo } from "./ui";\nimport EtiquetaPlano from "./EtiquetaPlano";\nimport { usePlano } from "../lib/usePlano";',
      ],
      [
        "hook",
        /(export default function NovoClienteRapido\(\{[\s\S]*?\}: Props\) \{)/,
        (m) =>
          m +
          '\n  const { permite } = usePlano();\n  const podeNascimento = permite("cli.nascimento");\n  const podeMarketing = permite("cli.marketing");',
      ],
      ...passosNascimentoMarketing,
    ],
    rapido,
  );
  gravar(rapido, r);
}

// 3) tela de Clientes
const pagina = "src/app/(app)/clientes/page.tsx";

if (existsSync(pagina + ".bak-fase6")) {
  copyFileSync(pagina + ".bak-fase6", pagina);
  console.log("Versão anterior da fase 6 desfeita: " + pagina);
}

let t = ler(pagina);

if (t.includes("podeNascimento")) {
  console.log("Já aplicado: " + pagina);
} else if (t.includes("BLOQUEIO")) {
  console.error("A página de clientes tem a versão anterior da fase 6 e não há .bak-fase6 para desfazer. Nada foi alterado.");
  process.exit(1);
} else {
  t = aplicar(
    t,
    [
      [
        "imports",
        /import Paginacao from "\.\.\/\.\.\/components\/Paginacao";/,
        () =>
          'import Paginacao from "../../components/Paginacao";\n' +
          'import EtiquetaPlano from "../../components/EtiquetaPlano";\n' +
          'import { usePlano } from "../../lib/usePlano";\n' +
          'import { rotuloBloqueio } from "../../lib/planos";',
      ],
      [
        "hook",
        /export default function ClientesPage\(\) \{/,
        () =>
          'export default function ClientesPage() {\n  const { permite } = usePlano();\n  const podeNascimento = permite("cli.nascimento");\n  const podeMarketing = permite("cli.marketing");',
      ],
      ["aniversariantes", /<Aniversariantes \/>/, () => '{permite("cli.aniversariantes") ? <Aniversariantes /> : null}'],
      [
        "historico onclick",
        /onClick=\{\(\) => setHistorico\(\{ id: cliente\.id, nome: cliente\.nome \}\)\}/,
        (m) =>
          'disabled={!permite("cli.historico")}\n                    title={permite("cli.historico") ? undefined : rotuloBloqueio("cli.historico")}\n                    ' +
          m,
      ],
      [
        "historico classe",
        /"rounded-xl bg-purple-50 px-3 py-2 text-sm font-semibold text-purple-700 hover:bg-purple-100"/,
        () =>
          '"rounded-xl bg-purple-50 px-3 py-2 text-sm font-semibold text-purple-700 hover:bg-purple-100 disabled:cursor-not-allowed disabled:opacity-50"',
      ],
      [
        "historico rotulo",
        />(\s*)Histórico(\s*)<\/button>/,
        (m, a, b) => ">" + a + 'Histórico<EtiquetaPlano recurso="cli.historico" className="ml-1.5" />' + b + "</button>",
      ],
      ...passosNascimentoMarketing,
    ],
    pagina,
  );
  gravar(pagina, t);
}
