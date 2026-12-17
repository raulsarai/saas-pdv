import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(arquivo) {
  if (!existsSync(arquivo)) {
    console.error("Arquivo não encontrado: " + arquivo);
    process.exit(1);
  }

  return readFileSync(arquivo, "utf8");
}

function gravar(arquivo, texto) {
  if (!existsSync(arquivo + ".bak-fase14")) copyFileSync(arquivo, arquivo + ".bak-fase14");
  writeFileSync(arquivo, texto);
  console.log("Atualizado: " + arquivo);
}

const guarda = "src/server/modules/plan-guard.ts";
let g = ler(guarda);

if (g.includes("exigirHistorico")) {
  console.log("Já aplicado: " + guarda);
} else {
  g +=
    "\n// Essencial enxerga os últimos 12 meses de relatórios.\n" +
    "export async function exigirHistorico(tenantId: string, de: string) {\n" +
    "  const plano = await planoDoTenant(tenantId);\n\n" +
    "  if (plano !== 'essencial') return;\n\n" +
    "  const inicio = Date.parse(de);\n\n" +
    "  if (Number.isNaN(inicio)) return;\n\n" +
    "  const limite = new Date();\n\n" +
    "  limite.setMonth(limite.getMonth() - 12);\n\n" +
    "  if (inicio < limite.getTime()) {\n" +
    "    throw new ApiError(403, 'HISTORY_LIMIT', 'Seu plano mostra relatórios dos últimos 12 meses.');\n" +
    "  }\n" +
    "}\n";
  gravar(guarda, g);
}

const rota = "src/app/api/v1/reports/route.ts";
let r = ler(rota);

if (r.includes("exigirHistorico")) {
  console.log("Já aplicado: " + rota);
} else {
  const imp = "import { getReport, reportQuerySchema } from '@/server/modules/reports';";
  const chamada = "const dados = await getReport(ctx, parsed.data);";

  if (!r.includes(imp) || !r.includes(chamada)) {
    console.error("Âncoras não encontradas em " + rota + ". Nada foi alterado neste arquivo.");
    process.exit(1);
  }

  r = r.replace(imp, imp + "\nimport { exigirHistorico } from '@/server/modules/plan-guard';");
  r = r.replace(chamada, "await exigirHistorico(ctx.tenantId, parsed.data.de);\n\n  " + chamada);
  gravar(rota, r);
}
