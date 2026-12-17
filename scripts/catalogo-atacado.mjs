import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(arquivo) {
  if (!existsSync(arquivo)) {
    console.error("Arquivo não encontrado: " + arquivo);
    process.exit(1);
  }

  return readFileSync(arquivo, "utf8");
}

function gravar(arquivo, texto) {
  if (!existsSync(arquivo + ".bak-atacado")) copyFileSync(arquivo, arquivo + ".bak-atacado");
  writeFileSync(arquivo, texto);
  console.log("Atualizado: " + arquivo);
}

// 1) Tela de configuração do catálogo
const pagina = "src/app/(app)/configuracoes/catalogo/page.tsx";
let p = ler(pagina);

if (p.includes("atacadoLiberado")) {
  console.log("Já aplicado: " + pagina);
} else {
  if (!/Preço exibido/.test(p)) {
    console.error("Campo 'Preço exibido' não encontrado em " + pagina + ". Nada foi alterado.");
    process.exit(1);
  }

  if (!p.includes("usePlano")) {
    p = p.replace(
      /import \{ ImagemUpload \} from "\.\.\/\.\.\/\.\.\/components\/ui";/,
      (m) => m + '\nimport { usePlano } from "../../../lib/usePlano";',
    );
    p = p.replace(
      /export default function ConfiguracoesCatalogo\(\) \{/,
      'export default function ConfiguracoesCatalogo() {\n  const { permite } = usePlano();',
    );
  }

  if (!/const \{ permite \} = usePlano\(\);/.test(p)) {
    console.error("Não foi possível inserir o hook de plano em " + pagina + ". Nada foi alterado.");
    process.exit(1);
  }

  p = p.replace(/const \{ permite \} = usePlano\(\);/, 'const { permite } = usePlano();\n  const atacadoLiberado = permite("pdv.atacado");');

  const campo = /(<label className=\{rotuloCampo\}>\s*Preço exibido[\s\S]*?<\/label>)/;

  if (!campo.test(p)) {
    console.error("Bloco 'Preço exibido' não encontrado. Nada foi alterado.");
    process.exit(1);
  }

  p = p.replace(campo, "{atacadoLiberado ? (\n            $1\n          ) : null}");
  gravar(pagina, p);
}

// 2) Catálogo público: Essencial sempre mostra preço de varejo
const servidor = "src/server/modules/public-catalog.ts";
let s = ler(servidor);

if (s.includes("config.priceMode === 'wholesale' && plano !== 'essencial'")) {
  console.log("Já aplicado: " + servidor);
} else {
  if (!s.includes("const plano = await planoDoCatalogo")) {
    console.error("A Fase 4 ainda não foi aplicada em " + servidor + ". Aplique a Fase 4 antes. Nada foi alterado.");
    process.exit(1);
  }

  const alvo = "config.priceMode === 'wholesale' ? produto.wholesale_price : produto.retail_price";

  if (!s.includes(alvo)) {
    console.error("Âncora do preço não encontrada em " + servidor + ". Nada foi alterado.");
    process.exit(1);
  }

  s = s.replace(
    alvo,
    "config.priceMode === 'wholesale' && plano !== 'essencial' ? produto.wholesale_price : produto.retail_price",
  );
  gravar(servidor, s);
}
