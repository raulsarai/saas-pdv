import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export const createSaleSchema = z.object({
  cashRegisterId: z.string().uuid().nullable().optional(),
  idempotencyKey: z.string().min(8).max(100),
  customerName: z.string().trim().max(120).nullable().optional(),
  discount: z.number().min(0).default(0),
  items: z
    .array(
      z.object({
        variant_id: z.string().uuid(),
        modality: z.enum(['varejo', 'atacado']),
        quantity: z.number().int().positive().max(100_000),
        unit_price: z.number().nonnegative().optional(),
        rotulo: z.string().max(160).optional(),
        valores: z.record(z.string(), z.string().max(60)).optional(),
      })
    )
    .min(1)
    .max(500),
  payments: z
    .array(
      z.object({
        method: z.string().min(2).max(40),
        amount: z.number().positive(),
      })
    )
    .min(1)
    .max(10),
});

export type CreateSaleInput = z.infer<typeof createSaleSchema>;

const SELECT_SALE =
  'id, receipt_number, customer_name, subtotal, discount, total, created_at, sale_items(id, product_id, variant_id, product_name, sku, modality, quantity, unit_price, unit_cost, embedded_pct, line_total, attributes, variation_label, category_id, subcategory_id, supplier_id, line_no), sale_payments(method, amount)';

type SaleItemRow = {
  id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name: string;
  sku: string | null;
  modality: 'varejo' | 'atacado';
  quantity: number;
  unit_price: number;
  unit_cost: number;
  embedded_pct: number;
  line_total: number;
  attributes: Record<string, string> | null;
  variation_label: string | null;
  category_id: string | null;
  subcategory_id: string | null;
  supplier_id: string | null;
  line_no: number;
};

type SaleRow = {
  id: string;
  receipt_number: number;
  customer_name: string | null;
  subtotal: number;
  discount: number;
  total: number;
  created_at: string;
  sale_items: SaleItemRow[] | null;
  sale_payments: { method: string; amount: number }[] | null;
};

function dataLocal(iso: string) {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

function mapSale(venda: SaleRow, ocultarCustos: boolean) {
  const itens = [...(venda.sale_items ?? [])].sort((a, b) => a.line_no - b.line_no);
  const formaPagamento = venda.sale_payments?.[0]?.method ?? 'Dinheiro';
  const subtotal = Number(venda.subtotal);
  const total = Number(venda.total);
  const fatorDesconto = subtotal > 0 ? total / subtotal : 1;

  const cupom = {
    id: venda.id,
    numero: Number(venda.receipt_number),
    dataHora: venda.created_at,
    cliente: venda.customer_name ?? '',
    formaPagamento,
    itens: itens.map((item) => {
      const rotulo = item.variation_label ?? '';

      return {
        nome: !rotulo || rotulo === 'Único' ? item.product_name : `${item.product_name} - ${rotulo}`,
        sku: item.sku ?? '',
        modalidade: item.modality,
        quantidade: item.quantity,
        precoUnitario: Number(item.unit_price),
        total: Number(item.line_total),
      };
    }),
    subtotal,
    desconto: Number(venda.discount),
    total,
  };

  const vendas = itens.map((item) => ({
    id: item.id,
    cupomId: venda.id,
    produtoId: item.product_id ?? '',
    varianteId: item.variant_id ?? '',
    nomeProduto: item.product_name,
    rotuloVariacao: item.variation_label ?? 'Único',
    sku: item.sku ?? '',
    valores: item.attributes ?? {},
    categoriaId: item.category_id ?? '',
    subcategoriaId: item.subcategory_id ?? '',
    fornecedorId: item.supplier_id ?? '',
    modalidade: item.modality,
    quantidade: item.quantity,
    precoPraticado: Number(item.unit_price) * fatorDesconto,
    custoUnitario: ocultarCustos ? 0 : Number(item.unit_cost),
    percEmbutidos: ocultarCustos ? 0 : Number(item.embedded_pct),
    data: dataLocal(venda.created_at),
    formaPagamento,
  }));

  return { cupom, vendas };
}

export async function getSales(ctx: AuthContext) {
  const { data, error } = await ctx.supabase
    .from('sales')
    .select(SELECT_SALE)
    .eq('tenant_id', ctx.tenantId)
    .eq('status', 'completed')
    .order('created_at', { ascending: false })
    .limit(2000);

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'getSales', message: error.message })
    );
    throw new ApiError(500, 'SALES_READ_FAILED', 'Não foi possível ler as vendas.');
  }

  const mapeadas = ((data ?? []) as unknown as SaleRow[]).map((venda) =>
    mapSale(venda, ctx.role === 'cashier')
  );

  return {
    cupons: mapeadas.map((item) => item.cupom),
    vendas: mapeadas.flatMap((item) => item.vendas),
  };
}

async function getSaleById(ctx: AuthContext, saleId: string) {
  const { data, error } = await ctx.supabase
    .from('sales')
    .select(SELECT_SALE)
    .eq('id', saleId)
    .eq('tenant_id', ctx.tenantId)
    .single();

  if (error || !data) {
    throw new ApiError(500, 'SALE_READ_FAILED', 'A venda foi registrada, mas não foi possível lê-la.');
  }

  return mapSale(data as unknown as SaleRow, ctx.role === 'cashier');
}

export async function createSale(ctx: AuthContext, input: CreateSaleInput) {
  if (ctx.role === 'cashier' && input.items.some((i) => i.unit_price !== undefined)) {
    throw new ApiError(403, 'PRICE_OVERRIDE_FORBIDDEN', 'Operador não pode alterar o preço unitário.');
  }

  const { data: settings } = await ctx.supabase
    .from('store_settings')
    .select('max_pdv_discount_pct')
    .eq('tenant_id', ctx.tenantId)
    .single();

  const variantIds = input.items.map((i) => i.variant_id);
  const { data: variants, error: variantsError } = await ctx.supabase
    .from('product_variants')
    .select('id, products(retail_price, wholesale_price)')
    .in('id', variantIds)
    .eq('tenant_id', ctx.tenantId);

  if (variantsError || !variants) {
    throw new ApiError(400, 'VARIANTS_LOOKUP_FAILED', 'Não foi possível validar os produtos.');
  }

  const priceMap = new Map(
    variants.map((v) => {
      const prod = Array.isArray(v.products) ? v.products[0] : v.products;
      return [v.id, prod];
    })
  );

  const promoPorItem = new Map<
    string,
    { preco: number; original: number; promotion_id: string | null; nome: string | null; max_por_venda: number }
  >();

  for (const item of input.items) {
    const chave = `${item.variant_id}|${item.modality}`;

    if (promoPorItem.has(chave)) continue;

    const prod = priceMap.get(item.variant_id);

    if (!prod) {
      throw new ApiError(404, 'VARIANT_NOT_FOUND', `Variação ${item.variant_id} não encontrada.`);
    }

    const basePrice =
      item.modality === 'atacado' ? Number(prod.wholesale_price) : Number(prod.retail_price);

    const { data: promo, error: erroPromo } = await ctx.supabase.rpc('preco_promocional', {
      p_variant_id: item.variant_id,
      p_preco_base: basePrice,
    });

    if (erroPromo) {
      throw new ApiError(400, 'PRICING_FAILED', erroPromo.message);
    }

    promoPorItem.set(chave, {
      preco: Number(promo?.preco ?? basePrice),
      original: Number(promo?.preco_original ?? basePrice),
      promotion_id: promo?.promotion_id ?? null,
      nome: promo?.nome ?? null,
      max_por_venda: Number(promo?.max_por_venda ?? 0),
    });
  }

  const itensFinalize = input.items.map((item) => {
    const promo = promoPorItem.get(`${item.variant_id}|${item.modality}`);

    if (!promo?.promotion_id) return item;

    return { ...item, unit_price: promo.preco };
  });

  const temPromocao = [...promoPorItem.values()].some((item) => item.promotion_id);

  const quantidadePorPromocao = new Map<string, number>();

  for (const item of input.items) {
    const promo = promoPorItem.get(`${item.variant_id}|${item.modality}`);

    if (!promo?.promotion_id) continue;

    quantidadePorPromocao.set(
      promo.promotion_id,
      (quantidadePorPromocao.get(promo.promotion_id) ?? 0) + item.quantity,
    );
  }

  for (const [promotionId, quantidade] of quantidadePorPromocao) {
    const promo = [...promoPorItem.values()].find((item) => item.promotion_id === promotionId);

    if (promo && promo.max_por_venda > 0 && quantidade > promo.max_por_venda) {
      throw new ApiError(
        422,
        'LIMITE_PROMOCAO',
        `A promoção "${promo.nome}" permite no máximo ${promo.max_por_venda} unidade(s) por venda.`
      );
    }
  }

  const subtotal = input.items.reduce((acc, item) => {
    const promo = promoPorItem.get(`${item.variant_id}|${item.modality}`);
    const prod = priceMap.get(item.variant_id);
    if (!prod || !promo) {
      throw new ApiError(404, 'VARIANT_NOT_FOUND', `Variação ${item.variant_id} não encontrada.`);
    }
    const basePrice =
      item.modality === 'atacado' ? Number(prod.wholesale_price) : Number(prod.retail_price);
    const digitado =
      ctx.role !== 'cashier' && item.unit_price !== undefined ? item.unit_price : basePrice;
    const effectivePrice = promo.promotion_id ? promo.preco : digitado;
    return acc + effectivePrice * item.quantity;
  }, 0);

  if (temPromocao && input.discount > 0) {
    throw new ApiError(
      422,
      'PROMO_EXCLUSIVE_DISCOUNT',
      'Esta venda tem promoção. Desconto manual não pode ser aplicado junto.'
    );
  }

  if (temPromocao && input.payments.some((p) => p.method.toLowerCase() === 'cashback')) {
    throw new ApiError(
      422,
      'PROMO_EXCLUSIVE_CASHBACK',
      'Cashback não pode ser usado junto com promoção.'
    );
  }

  const maxDiscount = subtotal * ((settings?.max_pdv_discount_pct ?? 100) / 100);
  if (input.discount > maxDiscount + 0.01) {
    throw new ApiError(422, 'DISCOUNT_LIMIT_EXCEEDED', 'Desconto acima do limite permitido.');
  }

  const expectedTotal = Math.max(subtotal - input.discount, 0);
  const paymentsTotal = input.payments.reduce((acc, p) => acc + p.amount, 0);

  if (Math.abs(paymentsTotal - expectedTotal) > 0.01) {
    throw new ApiError(
      422,
      'PAYMENT_MISMATCH',
      `Soma dos pagamentos (${paymentsTotal.toFixed(2)}) difere do total (${expectedTotal.toFixed(2)}).`
    );
  }

  const { data: caixaAberto } = await ctx.supabase
    .from('cash_sessions')
    .select('id')
    .eq('tenant_id', ctx.tenantId)
    .eq('status', 'open')
    .maybeSingle();

  const { data: saleId, error } = await ctx.supabase.rpc('finalize_sale', {
    p_tenant_id: ctx.tenantId,
    p_cash_register_id: null,
    p_idempotency_key: input.idempotencyKey,
    p_customer_name: input.customerName ?? null,
    p_discount: input.discount,
    p_items: itensFinalize,
    p_payments: input.payments,
  });

  if (error) {
    throw new ApiError(400, 'SALE_FAILED', error.message);
  }

  const { data: linhas } = await ctx.supabase
    .from('sale_items')
    .select('id, line_no')
    .eq('sale_id', saleId as string)
    .order('line_no', { ascending: true });

  const linhasGravadas = (linhas ?? []) as { id: string; line_no: number }[];

  for (let indice = 0; indice < itensFinalize.length; indice += 1) {
    const item = itensFinalize[indice];
    const promo = promoPorItem.get(`${item.variant_id}|${item.modality}`);
    const linha = linhasGravadas[indice];

    if (!promo?.promotion_id || !linha) continue;

    await ctx.supabase
      .from('sale_items')
      .update({
        promotion_id: promo.promotion_id,
        preco_original: promo.original,
        desconto_promocional: Number(((promo.original - promo.preco) * item.quantity).toFixed(2)),
      })
      .eq('id', linha.id);
  }

  if (caixaAberto?.id) {
    await ctx.supabase
      .from('sales')
      .update({ cash_session_id: caixaAberto.id })
      .eq('id', saleId as string)
      .eq('tenant_id', ctx.tenantId);
  }

  return getSaleById(ctx, saleId as string);
}

export async function cancelSale(ctx: AuthContext, saleId: string, reason: string) {
  const { error } = await ctx.supabase.rpc('cancel_sale', {
    p_tenant_id: ctx.tenantId,
    p_sale_id: saleId,
    p_reason: reason,
  });

  if (error) {
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(403, 'FORBIDDEN', 'Sem permissão para cancelar vendas.');
    }

    if (error.message.includes('não encontrada')) {
      throw new ApiError(404, 'SALE_NOT_FOUND', 'Venda não encontrada.');
    }

    throw new ApiError(400, 'SALE_CANCEL_FAILED', error.message);
  }
}
