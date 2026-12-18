import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

const arq = "src/app/(app)/configuracoes/assinatura/page.tsx";

if (!existsSync(arq)) { console.error("Arquivo não encontrado: " + arq); process.exit(1); }
if (!existsSync("src/app/components/ListaPlano.tsx")) { console.error("Extraia o zip antes: ListaPlano.tsx não encontrado."); process.exit(1); }

let p = readFileSync(arq, "utf8");

if (p.includes("ListaPlano")) {
  console.log("Já aplicado: " + arq);
  process.exit(0);
}

const imp = 'import { useEffect, useState } from "react";';

if (!p.includes(imp)) { console.error("Import do React não encontrado. Nada foi alterado."); process.exit(1); }

const ul = /<ul className="mt-4 flex-1 space-y-2 text-sm text-slate-700">[\s\S]*?<\/ul>/;

if (!ul.test(p)) { console.error("Lista de benefícios do cartão não encontrada. Nada foi alterado."); process.exit(1); }

p = p.replace(imp, imp + '\nimport ListaPlano from "../../../components/ListaPlano";');
p = p.replace(ul, "<ListaPlano plano={plano} planos={planos} />");

if (!existsSync(arq + ".bak-cards")) copyFileSync(arq, arq + ".bak-cards");
writeFileSync(arq, p);
console.log("Atualizado: " + arq);
