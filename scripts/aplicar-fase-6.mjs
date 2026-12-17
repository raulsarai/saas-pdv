import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(arquivo) {
  if (!existsSync(arquivo)) {
    console.error("Arquivo não encontrado: " + arquivo);
    process.exit(1);
  }

  return readFileSync(arquivo, "utf8");
}

function gravar(arquivo, texto) {
  copyFileSync(arquivo, arquivo + ".bak-fase6");
  writeFileSync(arquivo, texto);
  console.log("Atualizado: " + arquivo);
}

// 1) planos.ts: novos recursos
const planos = "src/app/lib/planos.ts";
let p = ler(planos);

if (!p.includes('"cli.historico"')) {
  const uniao = /(\| "cli\.completo")/;
  const mapa = /(  "cli\.completo": \{[^\n]*\},\n)/;

  if (!uniao.test(p) || !mapa.test(p)) {
    console.error("Âncoras de cli.completo não encontradas em planos.ts. Nada foi alterado.");
    process.exit(1);
  }

  p = p.replace(uniao, '$1\n  | "cli.historico"\n  | "cli.aniversariantes"\n  | "cli.inativos"\n  | "cli.fidelidade"');
  p = p.replace(
    mapa,
    '$1  "cli.historico": { plano: "pro", nome: "Histórico de compras do cliente" },\n' +
      '  "cli.aniversariantes": { plano: "pro", nome: "Aniversariantes" },\n' +
      '  "cli.inativos": { plano: "pro", nome: "Clientes inativos" },\n' +
      '  "cli.fidelidade": { plano: "pro", nome: "Fidelidade e cashback" },\n',
  );
  gravar(planos, p);
} else {
  console.log("Já aplicado: " + planos);
}

// 2) página de clientes
const arquivo = "src/app/(app)/clientes/page.tsx";
let t = ler(arquivo);

if (t.includes("EtiquetaPlano")) {
  console.log("Já aplicado: " + arquivo);
  process.exit(0);
}

const FIELDSET = '<fieldset disabled={!completo} className={BLOQUEIO}>';

const passos = [
  [
    "imports",
    /import Paginacao from "\.\.\/\.\.\/components\/Paginacao";/,
    () =>
      'import Paginacao from "../../components/Paginacao";\n' +
      'import EtiquetaPlano from "../../components/EtiquetaPlano";\n' +
      'import { usePlano } from "../../lib/usePlano";\n' +
      'import { rotuloBloqueio } from "../../lib/planos";\n\n' +
      'const BLOQUEIO =\n  "contents [&_input:disabled]:cursor-not-allowed [&_input:disabled]:opacity-50 [&_textarea:disabled]:cursor-not-allowed [&_textarea:disabled]:opacity-50";',
  ],
  [
    "hook",
    /export default function ClientesPage\(\) \{/,
    () =>
      'export default function ClientesPage() {\n  const { permite } = usePlano();\n  const completo = permite("cli.completo");',
  ],
  [
    "aviso",
    /<form onSubmit=\{salvar\} className="mt-5 grid gap-4">/,
    (m) =>
      m +
      '\n          {!completo ? (\n            <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">\n              <EtiquetaPlano recurso="cli.completo" />\n              Documento, e-mail, nascimento, endereço e observações\n            </p>\n          ) : null}',
  ],
  ["cpf abre", /(\s*)(<Campo rotulo="CPF ou CNPJ">)/, (m, a, b) => a + FIELDSET + a + b],
  [
    "cpf fecha",
    /(<\/Campo>)(\s*)(<Campo rotulo="Celular \/ WhatsApp \*">)/,
    (m, a, b, c) => a + "\n            </fieldset>" + b + c,
  ],
  ["email abre", /(\s*)(<Campo rotulo="E-mail">)/, (m, a, b) => a + FIELDSET + a + b],
  [
    "email fecha",
    /(<\/label>)(\s*<\/div>\s*<p className="text-sm font-semibold text-slate-700">Endereço<\/p>)/,
    (m, a, b) => a + "\n            </fieldset>" + b,
  ],
  [
    "endereco abre",
    /(\s*)(<p className="text-sm font-semibold text-slate-700">Endereço<\/p>)/,
    (m, a, b) => a + FIELDSET + a + b,
  ],
  [
    "endereco fecha",
    /(<\/Campo>)(\s*)(\{erro \? \()/,
    (m, a, b, c) => a + "\n          </fieldset>" + b + c,
  ],
  [
    "aniversariantes",
    /<Aniversariantes \/>/,
    () => '{permite("cli.aniversariantes") ? <Aniversariantes /> : null}',
  ],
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
];

for (const [nome, padrao, troca] of passos) {
  if (!padrao.test(t)) {
    console.error("Âncora não encontrada: " + nome + ". Nada foi alterado.");
    process.exit(1);
  }

  t = t.replace(padrao, troca);
}

gravar(arquivo, t);
