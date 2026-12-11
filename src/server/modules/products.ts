import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { converterImagens } from '@/server/modules/images';

const idOpcional = z.union([z.literal(''), z.string().uuid()]).default('');
const dinheiro = z.number().min(0).max(1_000_000_000);
const percentual = z.number().min(0).max(999);

const variacaoSchema = z.object({
  id: z.string().uuid(),
  sku: z.string().trim().max(60).default(''),
  valores: z.record(z.string(), z.string().max(60)).default({}),
  quantidade: z.number().int().min(0).max(1_000_000),
  estoque: z.number().int().min(0).max(1_000_000),
});

const vinculoFornecedorSchema = z.object({
  fornecedorId: z.string().uuid(),
  principal: z.boolean().default(false),
  codigoFornecedor: z.string().trim().max(60).default(''),
  ultimoCusto: dinheiro.nullable().default(null),
  prazoDias: z.number().int().min(0).max(3650).nullable().default(null),
  ativo: z.boolean().default(true),
});

const consumoInsumoSchema = z.object({
  insumoId: z.string().uuid(),
  quantidade: z.number().min(0).max(1_000_000),
});

const produtoSchema = z.object({
  id: z.string().uuid(),
  nome: z.string().trim().min(1, 'Informe o nome do produto.').max(160),
  imagem: z.string().max(3_000_000).default(''),
  categoriaId: idOpcional,
  subcategoriaId: idOpcional,
  fornecedorId: idOpcional,
  fornecedores: z.array(vinculoFornecedorSchema).max(20).optional(),
  insumos: z.array(consumoInsumoSchema).max(50).optional(),
  camposAtivos: z.record(z.string(), z.boolean()).default({}),
  tipoCompra: z.enum(['unitario', 'atacado']),
  valorTotalCompra: dinheiro,
  freteTotal: dinheiro,
  embalagemTotal: dinheiro,
  taxaCartao: percentual,
  impostos: percentual,
  custoFixoRateado: percentual,
  margemVarejo: percentual,
  margemAtacado: percentual,
  precoVendaVarejo: dinheiro,
  precoVendaAtacado: dinheiro,
  variacoes: z.array(variacaoSchema).min(1).max(500),
  criadoEm: z
    .string()
    .max(40)
    .default('')
    .refine((valor) => valor === '' || !Number.isNaN(Date.parse(valor)), 'Data inválida.'),
});

export const productsSchema = z
  .object({ produtos: z.array(produtoSchema).max(5000) })
  .superRefine((dados, contexto) => {
    const skus = new Set<string>();

    for (const produto of dados.produtos) {
      const fornecedoresDoProduto = new Set<string>();

      for (const vinculo of produto.fornecedores ?? []) {
        if (fornecedoresDoProduto.has(vinculo.fornecedorId)) {
          contexto.addIssue({
            code: 'custom',
            message: `Fornecedor repetido no produto ${produto.nome}`,
          });
        }

        fornecedoresDoProduto.add(vinculo.fornecedorId);
      }

      const insumosDoProduto = new Set<string>();

      for (const consumo of produto.insumos ?? []) {
        if (insumosDoProduto.has(consumo.insumoId)) {
          contexto.addIssue({
            code: 'custom',
            message: `Insumo repetido no produto ${produto.nome}`,
          });
        }

        insumosDoProduto.add(consumo.insumoId);
      }

      for (const variacao of produto.variacoes) {
        const sku = variacao.sku.toLowerCase();

        if (!sku) continue;

        if (skus.has(sku)) {
          contexto.addIssue({
            code: 'custom',
            message: `SKU duplicado: ${variacao.sku}`,
          });
        }

        skus.add(sku);
      }
    }
  });

export type ProductsInput = z.infer<typeof productsSchema>;

type ProdutoEntrada = ProductsInput['produtos'][number];
type VinculoEntrada = z.infer<typeof vinculoFornecedorSchema>;

type VariantRow = {
  id: string;
  sku: string | null;
  attributes: Record<string, string> | null;
  stock_quantity: number;
  purchased_quantity: number;
  sort_order: number;
};

type SupplierLinkRow = {
  supplier_id: string;
  is_primary: boolean;
  supplier_sku: string | null;
  last_cost: number | null;
  lead_time_days: number | null;
  active: boolean;
  sort_order: number;
};

type MaterialLinkRow = {
  material_id: string;
  quantity: number;
  sort_order: number;
};

type ProductRow = {
  id: string;
  name: string;
  image_url: string | null;
  category_id: string | null;
  subcategory_id: string | null;
  supplier_id: string | null;
  purchase_type: string;
  enabled_fields: Record<string, boolean> | null;
  purchase_total: number;
  freight_total: number;
  packaging_total: number;
  card_fee_pct: number;
  sales_tax_pct: number;
  fixed_cost_pct: number;
  retail_margin_pct: number;
  wholesale_margin_pct: number;
  retail_price: number;
  wholesale_price: number;
  created_at: string;
  product_variants: VariantRow[] | null;
  product_suppliers: SupplierLinkRow[] | null;
  supplies_cost: number;
  product_materials: MaterialLinkRow[] | null;
};

export async function getProducts(ctx: AuthContext) {
  const { data, error } = await ctx.supabase
    .from('products')
    .select(
      'id, name, image_url, category_id, subcategory_id, supplier_id, purchase_type, enabled_fields, purchase_total, freight_total, packaging_total, card_fee_pct, sales_tax_pct, fixed_cost_pct, retail_margin_pct, wholesale_margin_pct, retail_price, wholesale_price, created_at, product_variants(id, sku, attributes, stock_quantity, purchased_quantity, sort_order), product_suppliers(supplier_id, is_primary, supplier_sku, last_cost, lead_time_days, active, sort_order), supplies_cost, product_materials(material_id, quantity, sort_order)'
    )
    .eq('tenant_id', ctx.tenantId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'getProducts', message: error.message })
    );
    throw new ApiError(500, 'PRODUCTS_READ_FAILED', 'Não foi possível ler os produtos.');
  }

  const ocultarCustos = ctx.role === 'cashier';
  const valor = (numero: number) => (ocultarCustos ? 0 : Number(numero));

  const produtos = ((data ?? []) as unknown as ProductRow[]).map((item) => ({
    id: item.id,
    nome: item.name,
    imagem: item.image_url ?? '',
    categoriaId: item.category_id ?? '',
    subcategoriaId: item.subcategory_id ?? '',
    fornecedorId: item.supplier_id ?? '',
    fornecedores: [...(item.product_suppliers ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((vinculo) => ({
        fornecedorId: vinculo.supplier_id,
        principal: vinculo.is_primary,
        codigoFornecedor: vinculo.supplier_sku ?? '',
        ultimoCusto:
          ocultarCustos || vinculo.last_cost === null ? null : Number(vinculo.last_cost),
        prazoDias: vinculo.lead_time_days,
        ativo: vinculo.active,
      })),
    insumos: [...(item.product_materials ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((consumo) => ({
        insumoId: consumo.material_id,
        quantidade: Number(consumo.quantity),
      })),
    custoInsumos: valor(item.supplies_cost),
    camposAtivos: item.enabled_fields ?? {},
    tipoCompra: item.purchase_type,
    valorTotalCompra: valor(item.purchase_total),
    freteTotal: valor(item.freight_total),
    embalagemTotal: valor(item.packaging_total),
    taxaCartao: valor(item.card_fee_pct),
    impostos: valor(item.sales_tax_pct),
    custoFixoRateado: valor(item.fixed_cost_pct),
    margemVarejo: valor(item.retail_margin_pct),
    margemAtacado: valor(item.wholesale_margin_pct),
    precoVendaVarejo: Number(item.retail_price),
    precoVendaAtacado: Number(item.wholesale_price),
    variacoes: [...(item.product_variants ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((variacao) => ({
        id: variacao.id,
        sku: variacao.sku ?? '',
        valores: variacao.attributes ?? {},
        quantidade: variacao.purchased_quantity,
        estoque: variacao.stock_quantity,
      })),
    criadoEm: item.created_at,
  }));

  return { vazio: produtos.length === 0, produtos };
}

function vinculoPadrao(fornecedorId: string): VinculoEntrada {
  return {
    fornecedorId,
    principal: true,
    codigoFornecedor: '',
    ultimoCusto: null,
    prazoDias: null,
    ativo: true,
  };
}

// Garante exatamente um fornecedor principal e mantém fornecedorId (legado) em sincronia.
function normalizarFornecedores(produto: ProdutoEntrada): ProdutoEntrada {
  const legado = produto.fornecedorId;
  let lista: VinculoEntrada[] = produto.fornecedores
    ? produto.fornecedores.map((vinculo) => ({ ...vinculo }))
    : legado
      ? [vinculoPadrao(legado)]
      : [];

  if (produto.fornecedores && legado) {
    const existente = lista.find((vinculo) => vinculo.fornecedorId === legado);

    if (!existente) {
      lista = [vinculoPadrao(legado), ...lista.map((v) => ({ ...v, principal: false }))];
    } else if (!existente.principal) {
      lista = lista.map((v) => ({ ...v, principal: v.fornecedorId === legado }));
    }
  }

  if (lista.length > 0) {
    const indicePrincipal = Math.max(
      0,
      lista.findIndex((vinculo) => vinculo.principal)
    );

    lista = lista.map((vinculo, indice) => ({ ...vinculo, principal: indice === indicePrincipal }));
  }

  return {
    ...produto,
    fornecedorId: lista.find((vinculo) => vinculo.principal)?.fornecedorId ?? '',
    fornecedores: lista,
  };
}

export async function saveProducts(ctx: AuthContext, input: ProductsInput) {
  const normalizados = input.produtos.map(normalizarFornecedores);
  const produtos = await converterImagens(ctx, normalizados, 'produtos');

  const { error } = await ctx.supabase.rpc('replace_products', {
    p_tenant_id: ctx.tenantId,
    p_products: produtos,
  });

  if (error) {
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(403, 'FORBIDDEN', 'Sem permissão para alterar produtos.');
    }

    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'saveProducts', message: error.message })
    );
    throw new ApiError(400, 'PRODUCTS_SAVE_FAILED', error.message);
  }
}
