import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(a) { if (!existsSync(a)) { console.error("Arquivo não encontrado: " + a); process.exit(1); } return readFileSync(a, "utf8"); }
function gravar(a, t) { if (!existsSync(a + ".bak-fase15c")) copyFileSync(a, a + ".bak-fase15c"); writeFileSync(a, t); console.log("Atualizado: " + a); }
function falhar(m) { console.error(m + " Nada foi alterado."); process.exit(1); }

const rota = "src/app/api/v1/pricing/quote/route.ts";
let r = ler(rota);

if (r.includes("promocoesLiberadas")) {
  console.log("Já aplicado: " + rota);
} else {
  if (!r.includes("from '@/server/modules/plan-guard'")) {
    r = r.replace(
      "import { ApiError, parseJsonBody } from '@/server/http/api-error';",
      "import { ApiError, parseJsonBody } from '@/server/http/api-error';\nimport { planoDoTenant } from '@/server/modules/plan-guard';",
    );
  }

  const alvo = "  const ids = [...new Set(itens.map((item) => item.variant_id))];";

  if (!r.includes(alvo)) falhar("Âncora dos itens não encontrada em " + rota + ".");

  r = r.replace(
    alvo,
    alvo + "\n\n  const plano = await planoDoTenant(ctx.tenantId);\n  const promocoesLiberadas = plano !== 'essencial';",
  );

  const rpc = /    const \{ data: promo, error: erroPromo \} = await ctx\.supabase\.rpc\('preco_promocional', \{\n      p_variant_id: item\.variant_id,\n      p_preco_base: base,\n    \}\);\n\n    if \(erroPromo\) \{\n      throw new ApiError\(400, 'PRICING_FAILED', erroPromo\.message\);\n    \}/;

  if (!rpc.test(r)) falhar("Chamada de preço promocional não encontrada em " + rota + ".");

  r = r.replace(
    rpc,
    "    const promo = promocoesLiberadas\n      ? await ctx.supabase\n          .rpc('preco_promocional', {\n            p_variant_id: item.variant_id,\n            p_preco_base: base,\n          })\n          .then(({ data, error }) => {\n            if (error) throw new ApiError(400, 'PRICING_FAILED', error.message);\n            return data;\n          })\n      : null;",
  );

  gravar(rota, r);
}
