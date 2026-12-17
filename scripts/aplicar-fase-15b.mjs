import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(a) { if (!existsSync(a)) { console.error("Arquivo não encontrado: " + a); process.exit(1); } return readFileSync(a, "utf8"); }
function gravar(a, t) { if (!existsSync(a + ".bak-fase15b")) copyFileSync(a, a + ".bak-fase15b"); writeFileSync(a, t); console.log("Atualizado: " + a); }
function falhar(m) { console.error(m + " Nada foi alterado neste arquivo."); process.exit(1); }

/* Reabrir venda (PRO) */
const motivo = "src/app/components/MotivoCancelamento.tsx";
let m = ler(motivo);

if (m.includes('permite("pdv.reabrir")')) {
  console.log("Já aplicado: " + motivo);
} else {
  if (!m.includes("usePlano")) {
    const importAncora = m.match(/import [^\n]*from "[^"]+";\n/);
    if (!importAncora) falhar("Imports não encontrados em " + motivo + ".");
    m = m.replace(importAncora[0], importAncora[0] + 'import { usePlano } from "../../lib/usePlano";\n');
    m = m.replace(/(export default function [A-Za-z0-9_]+\([^)]*\) \{)/, '$1\n  const { permite } = usePlano();');
  }

  if (!m.includes("const { permite } = usePlano();")) falhar("Hook de plano não encontrado em " + motivo + ".");

  const alvo = /<button\s+type="button"\s+onClick=\{reabrir\}[\s\S]*?<\/button>/;

  if (!alvo.test(m)) falhar("Botão de reabrir não encontrado em " + motivo + ".");

  m = m.replace(alvo, (bloco) => '{permite("pdv.reabrir") ? (\n                  ' + bloco + '\n                ) : (\n                  <p className="mt-3 rounded-xl bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800">\n                    Reabrir venda está disponível no plano PRO.\n                  </p>\n                )}');
  gravar(motivo, m);
}

/* Tela de login (PRO) */
const cfg = "src/app/(app)/configuracoes/page.tsx";
let c = ler(cfg);

if (c.includes('permite("equipe.login")')) {
  console.log("Já aplicado: " + cfg);
} else {
  if (!c.includes("const { permite } = usePlano();")) falhar("Aplique antes a Fase 15 em " + cfg + ".");

  if (c.includes(".filter(([valor]) => valor !== \"impressora\"")) {
    c = c.replace(
      'valor !== "impressora" || permite("pdv.impressao_termica")',
      'valor !== "impressora" || permite("pdv.impressao_termica"))\n              .filter(([valor]) => valor !== "login" || permite("equipe.login")',
    );
  } else {
    c = c.replace(
      /\] as const\s*\)\.map\(\(\[valor, rotulo\]\) => \(/,
      '] as const\n            )\n              .filter(([valor]) => valor !== "login" || permite("equipe.login"))\n              .map(([valor, rotulo]) => (',
    );
  }

  c = c.replace('{secaoConfig === "login" ? (', '{permite("equipe.login") && secaoConfig === "login" ? (');

  if (!c.includes('permite("equipe.login") && secaoConfig === "login"')) {
    c = c.replace(
      '          <ConfiguracaoLogin config={config} aoSalvar={marcarSalvo} />',
      '          <ConfiguracaoLogin config={config} aoSalvar={marcarSalvo} />',
    );
  }

  gravar(cfg, c);
}
