import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

const arq = "src/app/lib/planos.ts";

if (!existsSync(arq)) { console.error("Arquivo não encontrado: " + arq); process.exit(1); }

let p = readFileSync(arq, "utf8");

if (p.includes('"equipe.login"')) {
  console.log("Já aplicado: " + arq);
  process.exit(0);
}

if (!p.includes('| "equipe.papeis"')) { console.error("Tipo equipe.papeis não encontrado."); process.exit(1); }

p = p.replace('  | "equipe.papeis"', '  | "equipe.papeis"\n  | "equipe.login"');

if (!p.includes('"equipe.papeis": { plano: "scale"')) { console.error("Recurso equipe.papeis não encontrado."); process.exit(1); }

p = p.replace(
  '  "equipe.papeis": { plano: "scale", nome: "Papéis e permissões personalizados" },',
  '  "equipe.papeis": { plano: "scale", nome: "Papéis e permissões personalizados" },\n  "equipe.login": { plano: "pro", nome: "Tela de login personalizada" },',
);

if (!existsSync(arq + ".bak-fase15e")) copyFileSync(arq, arq + ".bak-fase15e");
writeFileSync(arq, p);
console.log("Atualizado: " + arq);
