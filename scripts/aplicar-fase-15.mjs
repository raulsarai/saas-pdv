import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(a) { if (!existsSync(a)) { console.error("Arquivo não encontrado: " + a); process.exit(1); } return readFileSync(a, "utf8"); }
function gravar(a, t) { if (!existsSync(a + ".bak-fase15")) copyFileSync(a, a + ".bak-fase15"); writeFileSync(a, t); console.log("Atualizado: " + a); }
function falhar(m) { console.error(m + " Nada foi alterado neste arquivo."); process.exit(1); }

const pdv = "src/app/(app)/pdv/page.tsx";
let p = ler(pdv);

if (p.includes('permite("pdv.cortesia")')) {
  console.log("Já aplicado: " + pdv);
} else {
  const hook = p.match(/const \{([\s\S]*?)\} = usePlano\(\);/);

  if (hook) {
    if (!hook[1].includes("permite")) {
      p = p.replace(hook[0], "const {" + hook[1].replace(/\s*$/, "") + ", permite } = usePlano();");
      console.log("permite adicionado ao hook existente do PDV.");
    }
  } else {
    if (!p.includes("usePlano")) {
      p = p.replace(/(import [^\n]*from "\.\.\/\.\.\/\.\.\/components\/ui";)/, '$1\nimport { usePlano } from "../../../lib/usePlano";');
      p = p.replace(/(export default function [A-Za-z0-9_]+\(\) \{)/, '$1\n  const { permite } = usePlano();');
    }

    if (!/const \{[^}]*permite[^}]*\} = usePlano\(\);/.test(p)) falhar("Não foi possível inserir o hook de plano em " + pdv + ".");
  }

  if (!p.includes('permite("pdv.cashback")')) {
    const ini = p.indexOf('<Campo rotulo="Cashback">');
    const fim = ini >= 0 ? p.indexOf("</Campo>", ini) : -1;

    if (ini < 0 || fim < 0) falhar("Campo de cashback não encontrado em " + pdv + ".");

    const bloco = p.slice(ini, fim + "</Campo>".length);
    p = p.replace(bloco, '{permite("pdv.cashback") ? (\n' + bloco + '\n            ) : null}');
    console.log("Cashback protegido por PRO.");
  }

  if (!p.includes('permite("pdv.desc_funcionario")')) {
    const alvo = "{carrinho.length > 0 && temFuncionarios ? (";
    if (!p.includes(alvo)) falhar("Bloco de desconto de funcionário não encontrado em " + pdv + ".");
    p = p.replace(alvo, '{carrinho.length > 0 && temFuncionarios && permite("pdv.desc_funcionario") ? (');
    console.log("Desconto de funcionário protegido por PRO.");
  }

  if (!p.includes('permite("pdv.cortesia")')) {
    const alvo = "{carrinho.length === 0 ? null : cortesia ? (";
    if (!p.includes(alvo)) falhar("Bloco de cortesia não encontrado em " + pdv + ".");
    p = p.replace(alvo, '{carrinho.length === 0 || !permite("pdv.cortesia") ? null : cortesia ? (');
    console.log("Cortesia protegida por SCALE.");
  }

  gravar(pdv, p);
}

const cfg = "src/app/(app)/configuracoes/page.tsx";
let c = ler(cfg);

if (c.includes('permite("pdv.exigir_nome")')) {
  console.log("Já aplicado: " + cfg);
} else {
  if (!c.includes("usePlano")) {
    c = c.replace(/(import \{ salvarSecaoConfig, useEstadoConfig \} from "\.\.\/\.\.\/lib\/useConfigSecoes";)/, '$1\nimport { usePlano } from "../../lib/usePlano";');
    c = c.replace(/(export default function [A-Za-z0-9_]+\(\) \{)/, '$1\n  const { permite } = usePlano();');
  }

  if (!/const \{[^}]*permite[^}]*\} = usePlano\(\);/.test(c)) falhar("Hook de plano não encontrado em " + cfg + ".");

  if (!c.includes('permite("pdv.exigir_nome")')) {
    const re = /<Caixa\s+rotulo="Exigir nome do cliente para finalizar a venda"[\s\S]*?\/>/;
    const achado = c.match(re);

    if (!achado) falhar("Caixa 'Exigir nome do cliente' não encontrada em " + cfg + ".");

    c = c.replace(achado[0], '{permite("pdv.exigir_nome") ? (\n                ' + achado[0] + '\n                ) : null}');
    console.log("Exigir nome protegido por PRO.");
  }

  if (!c.includes('permite("pdv.impressao_termica")')) {
    if (!/\{\(\s*\[\s*\[\s*"empresa"/.test(c)) falhar("Lista de abas não encontrada em " + cfg + ".");

    c = c.replace(
      /\] as const\s*\)\.map\(\(\[valor, rotulo\]\) => \(/,
      '] as const\n            )\n              .filter(([valor]) => valor !== "impressora" || permite("pdv.impressao_termica"))\n              .map(([valor, rotulo]) => (',
    );

    c = c.replace('{secaoConfig === "impressora" ? (', '{permite("pdv.impressao_termica") && secaoConfig === "impressora" ? (');
    console.log("Aba Impressora protegida por PRO.");
  }

  gravar(cfg, c);
}
