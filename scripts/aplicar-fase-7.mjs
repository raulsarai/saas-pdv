import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(arquivo) {
  if (!existsSync(arquivo)) {
    console.error("Arquivo não encontrado: " + arquivo);
    process.exit(1);
  }

  return readFileSync(arquivo, "utf8");
}

function gravar(arquivo, texto) {
  if (!existsSync(arquivo + ".bak-fase7")) copyFileSync(arquivo, arquivo + ".bak-fase7");
  writeFileSync(arquivo, texto);
  console.log("Atualizado: " + arquivo);
}

const novos = [
  ["estoque.insumos", "pro", "Insumos (matéria-prima)"],
  ["estoque.fornecedores", "pro", "Fornecedores"],
  ["estoque.compras", "pro", "Compras e entrada de mercadoria"],
  ["estoque.promocoes", "pro", "Promoções"],
  ["estoque.reposicao", "pro", "Sugestão de reposição"],
  ["comissoes.modulo", "scale", "Comissões"],
  ["agenda.modulo", "scale", "Agenda e serviços"]
];

const planos = "src/app/lib/planos.ts";
let p = ler(planos);
const antes = p;

for (const [chave, plano, nome] of novos) {
  if (p.includes('"' + chave + '"')) continue;

  const uniao = /(\| "catalogo\.reserva")/;
  const mapa = /(  "catalogo\.reserva": \{[^\n]*\},\n)/;

  if (!uniao.test(p) || !mapa.test(p)) {
    console.error("Âncoras de catalogo.reserva não encontradas em planos.ts. Nada foi alterado.");
    process.exit(1);
  }

  p = p.replace(uniao, '$1\n  | "' + chave + '"');
  p = p.replace(mapa, '$1  "' + chave + '": { plano: "' + plano + '", nome: "' + nome + '" },\n');
}

if (p !== antes) gravar(planos, p);
else console.log("Já aplicado: " + planos);

const agenda = "src/app/(app)/agenda/layout.tsx";
let a = ler(agenda);

if (a.includes("AgendaLayoutInterno")) {
  console.log("Já aplicado: " + agenda);
} else {
  const alvo = /export default function AgendaLayout\(/;

  if (!alvo.test(a) || !/^"use client";/.test(a)) {
    console.error("Estrutura inesperada em " + agenda + ". Nada foi alterado.");
    process.exit(1);
  }

  a = a.replace(alvo, "function AgendaLayoutInterno(");
  a = a.replace(
    /^"use client";\r?\n/,
    '"use client";\n\nimport GuardaPlano from "../../components/GuardaPlano";\n',
  );
  a +=
    '\nexport default function AgendaLayout({ children }: { children: ReactNode }) {\n' +
    '  return (\n    <GuardaPlano recurso="agenda.modulo">\n      <AgendaLayoutInterno>{children}</AgendaLayoutInterno>\n    </GuardaPlano>\n  );\n}\n';
  gravar(agenda, a);
}
