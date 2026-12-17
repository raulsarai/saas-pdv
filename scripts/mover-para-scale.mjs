import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

const arquivo = "src/app/lib/planos.ts";

if (!existsSync(arquivo)) {
  console.error("Arquivo não encontrado: " + arquivo);
  process.exit(1);
}

let texto = readFileSync(arquivo, "utf8");
const original = texto;
const chaves = ["pdv.cortesia", "rel.uso_interno", "rel.perdas"];

for (const chave of chaves) {
  const padrao = new RegExp('("' + chave.replace(".", "\\.") + '": \\{ plano: ")(\\w+)(")');

  if (!padrao.test(texto)) {
    console.error("Recurso não encontrado em planos.ts: " + chave + ". Nada foi alterado.");
    process.exit(1);
  }

  texto = texto.replace(padrao, "$1scale$3");
}

if (!texto.includes('"estoque.perdas"')) {
  const uniao = /(\| "catalogo\.reserva")(;|\n)/;
  const mapa = /(  "catalogo\.reserva": \{[^\n]*\},\n)/;

  if (!uniao.test(texto) || !mapa.test(texto)) {
    console.error("Âncoras de catalogo.reserva não encontradas. Nada foi alterado.");
    process.exit(1);
  }

  texto = texto.replace(uniao, '$1\n  | "estoque.perdas"$2');
  texto = texto.replace(mapa, '$1  "estoque.perdas": { plano: "scale", nome: "Perdas de estoque" },\n');
}

if (texto !== original) {
  copyFileSync(arquivo, arquivo + ".bak-scale");
  writeFileSync(arquivo, texto);
  console.log("Atualizado: " + arquivo);
} else {
  console.log("Já aplicado: " + arquivo);
}
