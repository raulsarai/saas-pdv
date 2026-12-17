import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(arquivo) {
  if (!existsSync(arquivo)) {
    console.error("Arquivo não encontrado: " + arquivo);
    process.exit(1);
  }

  return readFileSync(arquivo, "utf8");
}

function gravar(arquivo, texto) {
  if (!existsSync(arquivo + ".bak-fase9")) copyFileSync(arquivo, arquivo + ".bak-fase9");
  writeFileSync(arquivo, texto);
  console.log("Atualizado: " + arquivo);
}

function patch(arquivo, marca, passos) {
  let t = ler(arquivo);

  if (t.includes(marca)) {
    console.log("Já aplicado: " + arquivo);
    return;
  }

  for (const [nome, padrao, troca] of passos) {
    if (!padrao.test(t)) {
      console.error("Âncora não encontrada em " + arquivo + ": " + nome + ". Nada foi alterado neste arquivo.");
      process.exit(1);
    }

    t = t.replace(padrao, troca);
  }

  gravar(arquivo, t);
}

patch("src/server/http/with-auth.ts", "exigirPlanoDaRota", [
  [
    "import",
    /import \{ ApiError, handleApiError \} from '\.\/api-error';/,
    () => "import { ApiError, handleApiError } from './api-error';\nimport { exigirPlanoDaRota } from '@/server/modules/plan-guard';",
  ],
  [
    "papel",
    /(if \(!allowedRoles\.includes\(role\)\) \{\s*throw new ApiError\(403, 'FORBIDDEN'[^;]*;\s*\})/,
    (m) => m + "\n\n      await exigirPlanoDaRota(req.method, req.nextUrl.pathname, membership.tenant_id);",
  ],
]);

patch("src/app/api/public/catalogo/[slug]/pedido/route.ts", "recursoLiberadoPorSlug", [
  [
    "import",
    /import \{ criarPedidoPublico, pedidoPublicoSchema, PedidoErro \} from '@\/server\/modules\/catalog-orders';/,
    (m) => m + "\nimport { recursoLiberadoPorSlug } from '@/server/modules/plan-guard';",
  ],
  [
    "try",
    /(\n  try \{\n    const pedido = await criarPedidoPublico)/,
    (m) =>
      "\n  if (!(await recursoLiberadoPorSlug(slug, 'catalogo.pedidos'))) {\n" +
      "    return NextResponse.json({ message: 'Este catálogo não está recebendo pedidos no momento.' }, { status: 403 });\n" +
      "  }\n" +
      m,
  ],
]);

patch("src/app/api/public/agenda/[slug]/book/route.ts", "recursoLiberadoPorSlug", [
  [
    "import",
    /import \{ ipDaRequisicao, limitar \} from '@\/server\/modules\/public-rate-limit';/,
    (m) => m + "\nimport { recursoLiberadoPorSlug } from '@/server/modules/plan-guard';",
  ],
  [
    "try",
    /(\n  try \{\n    const resultado = await reservarPublico)/,
    (m) =>
      "\n  if (!(await recursoLiberadoPorSlug(slug, 'agenda.modulo'))) {\n" +
      "    return Response.json({ message: 'Agendamento indisponível no momento.' }, { status: 403 });\n" +
      "  }\n" +
      m,
  ],
]);
