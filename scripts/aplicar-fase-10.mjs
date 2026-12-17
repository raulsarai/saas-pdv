import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(arquivo) {
  if (!existsSync(arquivo)) {
    console.error("Arquivo não encontrado: " + arquivo);
    process.exit(1);
  }

  return readFileSync(arquivo, "utf8");
}

function gravar(arquivo, texto) {
  if (!existsSync(arquivo + ".bak-fase10")) copyFileSync(arquivo, arquivo + ".bak-fase10");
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
    if (typeof padrao === "string" ? !t.includes(padrao) : !padrao.test(t)) {
      console.error("Âncora não encontrada em " + arquivo + ": " + nome + ". Nada foi alterado neste arquivo.");
      process.exit(1);
    }

    t = typeof padrao === "string" ? t.replace(padrao, troca) : t.replace(padrao, troca);
  }

  gravar(arquivo, t);
}

patch("src/app/lib/planos.ts", "clientes: { essencial: 300", [
  [
    "limites",
    "fotosPorProduto: { essencial: 3, pro: 5, scale: 8 },",
    () =>
      "fotosPorProduto: { essencial: 3, pro: 5, scale: 8 },\n  produtos: { essencial: 100, pro: 1000, scale: null },\n  clientes: { essencial: 300, pro: 3000, scale: null },",
  ],
]);

const extras = `

async function contar(tabela: 'customers' | 'products', tenantId: string) {
  const admin = adminClient();

  if (!admin) throw new ApiError(500, 'PLAN_CHECK_FAILED', 'Não foi possível validar o plano.');

  const { count, error } = await admin
    .from(tabela)
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId);

  if (error) {
    console.error(JSON.stringify({ level: 'ERROR', where: 'contar.' + tabela, message: error.message }));
    throw new ApiError(500, 'PLAN_CHECK_FAILED', 'Não foi possível validar o plano.');
  }

  return count ?? 0;
}

export async function exigirLimiteClientes(tenantId: string) {
  const plano = await planoDoTenant(tenantId);
  const limite = LIMITES.clientes[plano];

  if (limite === null) return;

  if ((await contar('customers', tenantId)) >= limite) {
    throw new ApiError(
      403,
      'LIMIT_REACHED',
      \`Seu plano permite até \${limite} clientes cadastrados. Faça upgrade para cadastrar mais.\`,
    );
  }
}

type ProdutoParaLimite = { id: string; nome: string; imagem: string; galeria: string[] };

// Só bloqueia o que aumenta: quem já está acima do limite pode editar e excluir.
export async function validarLimitesProdutos(tenantId: string, produtos: ProdutoParaLimite[]) {
  const plano = await planoDoTenant(tenantId);
  const limiteProdutos = LIMITES.produtos[plano];
  const limiteFotos: number = LIMITES.fotosPorProduto[plano];
  const admin = adminClient();

  if (!admin) throw new ApiError(500, 'PLAN_CHECK_FAILED', 'Não foi possível validar o plano.');

  const { data, error } = await admin.from('products').select('id, image_url, gallery').eq('tenant_id', tenantId);

  if (error) {
    console.error(JSON.stringify({ level: 'ERROR', where: 'validarLimitesProdutos', message: error.message }));
    throw new ApiError(500, 'PLAN_CHECK_FAILED', 'Não foi possível validar o plano.');
  }

  const atuais = new Map<string, number>();

  for (const linha of (data ?? []) as { id: string; image_url: string | null; gallery: string[] | null }[]) {
    const extras = Array.isArray(linha.gallery) ? linha.gallery.filter(Boolean).length : 0;

    atuais.set(linha.id, (linha.image_url ? 1 : 0) + extras);
  }

  if (limiteProdutos !== null && produtos.length > limiteProdutos && produtos.length > atuais.size) {
    throw new ApiError(
      403,
      'LIMIT_REACHED',
      \`Seu plano permite até \${limiteProdutos} produtos cadastrados. Faça upgrade para cadastrar mais.\`,
    );
  }

  for (const produto of produtos) {
    const total = (produto.imagem ? 1 : 0) + produto.galeria.filter(Boolean).length;
    const antes = atuais.get(produto.id) ?? 0;

    if (total > limiteFotos && total > antes) {
      throw new ApiError(
        403,
        'LIMIT_REACHED',
        \`Seu plano permite até \${limiteFotos} imagens por produto (\${produto.nome}).\`,
      );
    }
  }
}
`;

patch("src/server/modules/plan-guard.ts", "exigirLimiteClientes", [
  [
    "import",
    "import { libera, NOME_PLANO, RECURSOS, type Plano, type Recurso } from '@/app/lib/planos';",
    () => "import { libera, LIMITES, NOME_PLANO, RECURSOS, type Plano, type Recurso } from '@/app/lib/planos';",
  ],
  [
    "metodo",
    "if (metodo === 'GET' || metodo === 'HEAD' || metodo === 'OPTIONS') return;",
    (m) => m + "\n\n  if (metodo === 'POST' && caminho === '/api/v1/customers') await exigirLimiteClientes(tenantId);",
  ],
  ["fim", /\s*$/, () => extras],
]);

patch("src/app/api/v1/products/route.ts", "validarLimitesProdutos", [
  [
    "import",
    "import { getProducts, productsSchema, saveProducts } from '@/server/modules/products';",
    (m) => m + "\nimport { validarLimitesProdutos } from '@/server/modules/plan-guard';",
  ],
  [
    "salvar",
    "await saveProducts(ctx, parsed.data);",
    (m) => "await validarLimitesProdutos(ctx.tenantId, parsed.data.produtos);\n\n  " + m,
  ],
]);
