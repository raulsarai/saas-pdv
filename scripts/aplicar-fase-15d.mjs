import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(a) { if (!existsSync(a)) { console.error("Arquivo não encontrado: " + a); process.exit(1); } return readFileSync(a, "utf8"); }
function gravar(a, t) { if (!existsSync(a + ".bak-fase15d")) copyFileSync(a, a + ".bak-fase15d"); writeFileSync(a, t); console.log("Atualizado: " + a); }
function falhar(m) { console.error(m + " Nada foi alterado."); process.exit(1); }

const arq = "src/server/modules/sales.ts";
let s = ler(arq);

if (s.includes("promocoesLiberadas")) {
  console.log("Já aplicado: " + arq);
} else {
  if (!s.includes("planoDoTenant")) {
    const imp = s.match(/^import [^\n]*from '@\/server\/http\/api-error';\n/m);
    if (!imp) falhar("Import do ApiError não encontrado em " + arq + ".");
    s = s.replace(imp[0], imp[0] + "import { planoDoTenant } from '@/server/modules/plan-guard';\n");
  }

  const baseAncora = "      item.modality === 'atacado' ? Number(prod.wholesale_price) : Number(prod.retail_price);";
  const idxBase = s.indexOf(baseAncora);

  if (idxBase < 0) falhar("Cálculo de preço base não encontrado em " + arq + ".");

  const idxFor = s.lastIndexOf("for (", idxBase);

  if (idxFor < 0) falhar("Laço de itens não encontrado em " + arq + ".");

  const inicioLinha = s.lastIndexOf("\n", idxFor) + 1;
  const indent = s.slice(inicioLinha, idxFor);

  s = s.slice(0, inicioLinha) +
    indent + "const plano = await planoDoTenant(ctx.tenantId);\n" +
    indent + "const promocoesLiberadas = plano !== 'essencial';\n\n" +
    s.slice(inicioLinha);

  const bloco = /    const \{ data: promo, error: erroPromo \} = await ctx\.supabase\.rpc\('preco_promocional', \{\n      p_variant_id: item\.variant_id,\n      p_preco_base: basePrice,\n    \}\);\n\n    if \(erroPromo\) \{\n      throw new ApiError\(400, 'PRICING_FAILED', erroPromo\.message\);\n    \}/;

  if (!bloco.test(s)) falhar("Chamada de preço promocional não encontrada em " + arq + ".");

  s = s.replace(
    bloco,
    "    const { data: promo, error: erroPromo } = promocoesLiberadas\n      ? await ctx.supabase.rpc('preco_promocional', {\n          p_variant_id: item.variant_id,\n          p_preco_base: basePrice,\n        })\n      : { data: null, error: null };\n\n    if (erroPromo) {\n      throw new ApiError(400, 'PRICING_FAILED', erroPromo.message);\n    }",
  );

  gravar(arq, s);
}
