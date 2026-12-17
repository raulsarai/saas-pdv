import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(arquivo) {
  if (!existsSync(arquivo)) { console.error("Arquivo não encontrado: " + arquivo); process.exit(1); }
  return readFileSync(arquivo, "utf8");
}
function gravar(arquivo, texto) {
  if (!existsSync(arquivo + ".bak-fase15")) copyFileSync(arquivo, arquivo + ".bak-fase15");
  writeFileSync(arquivo, texto);
  console.log("Atualizado: " + arquivo);
}
function falhar(msg) { console.error(msg + " Nada foi alterado neste arquivo."); process.exit(1); }

/* ---------- PDV ---------- */
const pdv = "src/app/(app)/pdv/page.tsx";
let p = ler(pdv);

if (p.includes('permite("pdv.cortesia")')) {
  console.log("Já aplicado: " + pdv);
} else {
  if (!p.includes("usePlano")) {
    p = p.replace(/(import [^\n]*from "\.\.\/\.\.\/\.\.\/components\/ui";)/, '$1\nimport { usePlano } from "../../../lib/usePlano";');
    p = p.replace(/(export default function [A-Za-z0-9_]+\(\) \{)/, '$1\n  const { permite } = usePlano();');
  }

  if (!p.includes("const { permite } = usePlano();")) falhar("Hook de plano não encontrado em " + pdv + ".");

  if (!/permite\("pdv\.cashback"\)/.test(p)) {
    const ini = p.indexOf('<Campo rotulo="Cashback">');
    const fim = ini >= 0 ? p.indexOf("</Campo>", ini) : -1;
    const bloco = p.slice(ini, fim + "</Campo>".length);

    if (!bloco.includes('rotulo="Cashback"')) falhar("Campo de cashback não encontrado em " + pdv + ".");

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

/* ---------- Configurações ---------- */
const cfg = "src/app/(app)/configuracoes/page.tsx";
let c = ler(cfg);

if (c.includes('permite("pdv.exigir_nome")')) {
  console.log("Já aplicado: " + cfg);
} else {
  if (!c.includes("usePlano")) {
    c = c.replace(/(import \{ salvarSecaoConfig, useEstadoConfig \} from "\.\.\/\.\.\/lib\/useConfigSecoes";)/, '$1\nimport { usePlano } from "../../lib/usePlano";');
    c = c.replace(/(export default function [A-Za-z0-9_]+\(\) \{)/, '$1\n  const { permite } = usePlano();');
  }

  if (!c.includes("const { permite } = usePlano();")) falhar("Hook de plano não encontrado em " + cfg + ".");

  if (!c.includes('permite("pdv.exigir_nome")')) {
    const alvo = '<Caixa\n                  rotulo="Exigir nome do cliente para finalizar a venda"';
    if (!c.includes(alvo)) falhar("Caixa 'Exigir nome do cliente' não encontrada em " + cfg + ".");
    const fim = c.indexOf("/>", c.indexOf(alvo));
    const bloco = c.slice(c.indexOf(alvo), fim + 2);
    c = c.replace(bloco, '{permite("pdv.exigir_nome") ? (\n                ' + bloco + '\n                ) : null}');
    console.log("Exigir nome protegido por PRO.");
  }

  if (!c.includes('permite("pdv.impressao_termica")')) {
    const alvo = '["impressora", "Impressora"],';
    if (!c.includes(alvo)) falhar("Aba Impressora não encontrada em " + cfg + ".");
    c = c.replace(alvo, '...(permite("pdv.impressao_termica") ? ([["impressora", "Impressora"]] as const) : []),');
    console.log("Aba Impressora protegida por PRO.");
  }

  gravar(cfg, c);
}

/* ---------- Aba Impressora via URL direta ---------- */
const cfgImp = "src/app/(app)/configuracoes/page.tsx";
let ci = ler(cfgImp);

if (!ci.includes('secaoConfig === "impressora" ? (') && !ci.includes('permite("pdv.impressao_termica") && secaoConfig')) {
  const alvo = '{secaoConfig === "impressora" ? (';
  if (!ci.includes(alvo)) console.error("Aviso: guarda da aba Impressora não aplicada.");
  else { ci = ci.replace(alvo, '{permite("pdv.impressao_termica") && secaoConfig === "impressora" ? ('); gravar(cfgImp, ci); }
}
