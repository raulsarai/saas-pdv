import { readdirSync, readFileSync, writeFileSync, statSync, copyFileSync } from "node:fs";
import { join } from "node:path";

const raiz = "src";
const FRASE = "Disponível no plano";
let alterados = 0;
const pendentes = [];

function percorrer(pasta) {
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    const info = statSync(caminho);

    if (info.isDirectory()) percorrer(caminho);
    else if (/\.(tsx?|mjs)$/.test(nome) && !nome.includes(".bak")) tratar(caminho);
  }
}

function tratar(arquivo) {
  const original = readFileSync(arquivo, "utf8");

  if (!original.includes(FRASE)) return;

  let texto = original;

  texto = texto.replace(/Disponível no plano \$\{([^}]+)\}/g, (_, expr) => "${" + expr + ".toUpperCase()}");
  texto = texto.replace(/Disponível no plano \{([^}]+)\}/g, (_, expr) => "{" + expr + ".toUpperCase()}");
  texto = texto.replace(/Disponível no plano Pro/g, "PRO");
  texto = texto.replace(/Disponível no plano Scale/g, "SCALE");
  texto = texto.replace(/Disponível no plano Essencial/g, "ESSENCIAL");

  if (texto.includes(FRASE)) pendentes.push(arquivo);

  if (texto !== original) {
    copyFileSync(arquivo, arquivo + ".bak-rotulo");
    writeFileSync(arquivo, texto);
    alterados += 1;
    console.log("Atualizado: " + arquivo);
  }
}

percorrer(raiz);

console.log(alterados === 0 ? "Nenhum arquivo precisou de alteração." : alterados + " arquivo(s) atualizado(s).");

if (pendentes.length > 0) {
  console.log("Ainda contêm o texto antigo:");
  pendentes.forEach((arquivo) => console.log(" - " + arquivo));
}
