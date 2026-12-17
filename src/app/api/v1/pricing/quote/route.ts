import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { planoDoTenant } from '@/server/modules/plan-guard';

type ItemCotacao = {
  variant_id: string;
  modality: 'varejo' | 'atacado';
  quantity: number;
};

export const POST = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const itens = (body as { items?: ItemCotacao[] }).items ?? [];

  if (!Array.isArray(itens) || itens.length === 0 || itens.length > 500) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Itens inválidos para cotação.');
  }

  const ids = [...new Set(itens.map((item) => item.variant_id))];

  const plano = await planoDoTenant(ctx.tenantId);
  const promocoesLiberadas = plano !== 'essencial';

  const { data: variantes, error } = await ctx.supabase
    .from('product_variants')
    .select('id, products(retail_price, wholesale_price)')
    .in('id', ids)
    .eq('tenant_id', ctx.tenantId);

  if (error || !variantes) {
    throw new ApiError(400, 'VARIANTS_LOOKUP_FAILED', 'Não foi possível cotar os produtos.');
  }

  const precos = new Map(
    variantes.map((variante) => {
      const produto = Array.isArray(variante.products) ? variante.products[0] : variante.products;
      return [variante.id, produto];
    }),
  );

  let subtotal = 0;
  let economia = 0;
  let temPromocao = false;

  const cotados = [];

  for (const item of itens) {
    const produto = precos.get(item.variant_id);

    if (!produto) continue;

    const base = Number(
      item.modality === 'atacado' ? produto.wholesale_price : produto.retail_price,
    );

    const promo = promocoesLiberadas
      ? await ctx.supabase
          .rpc('preco_promocional', {
            p_variant_id: item.variant_id,
            p_preco_base: base,
          })
          .then(({ data, error }) => {
            if (error) throw new ApiError(400, 'PRICING_FAILED', error.message);
            return data;
          })
      : null;

    const preco = Number(promo?.preco ?? base);
    const original = Number(promo?.preco_original ?? base);

    subtotal += preco * item.quantity;
    economia += Number(promo?.desconto ?? 0) * item.quantity;

    if (promo?.promotion_id) temPromocao = true;

    cotados.push({
      variant_id: item.variant_id,
      modality: item.modality,
      quantity: item.quantity,
      preco,
      preco_original: original,
      promotion_id: promo?.promotion_id ?? null,
      promotion_nome: promo?.nome ?? null,
    });
  }

  return Response.json(
    {
      itens: cotados,
      subtotal: Number(subtotal.toFixed(2)),
      economia: Number(economia.toFixed(2)),
      temPromocao,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
});
