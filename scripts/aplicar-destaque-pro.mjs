import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

const arq = "src/app/(app)/configuracoes/assinatura/page.tsx";

if (!existsSync(arq)) { console.error("Arquivo não encontrado: " + arq); process.exit(1); }

let p = readFileSync(arq, "utf8");

if (p.includes("Melhor custo-benefício")) {
  console.log("Já aplicado: " + arq);
  process.exit(0);
}

function falhar(m) { console.error(m + " Nada foi alterado."); process.exit(1); }

const atual = "const atual = plano.id === assinatura.plano.id;";

if (!p.includes(atual)) falhar("Linha 'const atual' não encontrada.");

p = p.replace(atual, atual + '\n          const destaque = plano.id === "pro";');

const classe = 'className={"flex min-w-0 flex-col rounded-3xl bg-white p-6 shadow-sm " + (atual ? "ring-2 ring-purple-500" : "")}';

if (!p.includes(classe)) falhar("Classe do cartão não encontrada.");

p = p.replace(
  classe,
  'className={"relative flex min-w-0 flex-col rounded-3xl bg-white p-6 shadow-sm " + (atual ? "ring-2 ring-purple-500" : destaque ? "shadow-lg ring-2 ring-orange-400" : "")}',
);

const inicio = p.indexOf("<article");
const alvo = '<div className="flex items-center justify-between gap-2">';
const posicao = inicio >= 0 ? p.indexOf(alvo, inicio) : -1;

if (posicao < 0) falhar("Cabeçalho do cartão não encontrado.");

const selo =
  '{destaque ? (\n                <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-orange-500 px-3 py-1 text-xs font-bold text-white shadow">\n                  🔥 Melhor custo-benefício\n                </span>\n              ) : null}\n              ';

p = p.slice(0, posicao) + selo + p.slice(posicao);

if (!existsSync(arq + ".bak-destaque")) copyFileSync(arq, arq + ".bak-destaque");
writeFileSync(arq, p);
console.log("Atualizado: " + arq);
