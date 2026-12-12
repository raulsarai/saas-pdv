import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';

export const GET = withAuth(['owner', 'manager'], async (_req, ctx) => {
  const { data, error } = await ctx.supabase
    .from('promotions')
    .select('id, nome, tipo, valor, inicio, fim, ativa, max_por_venda, teto_campanha, preco_minimo, promotion_targets(escopo, target_id)')
    .eq('tenant_id', ctx.tenantId)
    .order('criado_em', { ascending: false });

  if (error) {
    throw new ApiError(500, 'PROMOTIONS_READ_FAILED', 'Não foi possível ler as promoções.');
  }

  return Response.json({ promocoes: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
});

export const POST = withAuth(['owner', 'manager'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const dados = body as {
    id?: string;
    nome?: string;
    tipo?: 'percentual' | 'preco_fixo';
    valor?: number;
    inicio?: string;
    fim?: string | null;
    ativa?: boolean;
    max_por_venda?: number;
    teto_campanha?: number;
    preco_minimo?: number;
    escopo?: 'produto' | 'variacao' | 'subcategoria' | 'categoria';
    alvoId?: string;
  };

  if (!dados.nome?.trim() || !dados.alvoId || !dados.tipo || !dados.valor) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Dados da promoção incompletos.');
  }

  const corpo = {
    tenant_id: ctx.tenantId,
    nome: dados.nome.trim(),
    tipo: dados.tipo,
    valor: dados.valor,
    inicio: dados.inicio,
    fim: dados.fim ?? null,
    ativa: dados.ativa ?? true,
    max_por_venda: dados.max_por_venda ?? 0,
    teto_campanha: dados.teto_campanha ?? 0,
    preco_minimo: dados.preco_minimo ?? 0,
    atualizado_em: new Date().toISOString(),
  };

  let promotionId = dados.id;

  if (promotionId) {
    const { error } = await ctx.supabase
      .from('promotions')
      .update(corpo)
      .eq('id', promotionId)
      .eq('tenant_id', ctx.tenantId);

    if (error) throw new ApiError(400, 'PROMOTION_UPDATE_FAILED', error.message);
  } else {
    const { data, error } = await ctx.supabase
      .from('promotions')
      .insert(corpo)
      .select('id')
      .single();

    if (error) throw new ApiError(400, 'PROMOTION_CREATE_FAILED', error.message);

    promotionId = data.id as string;
  }

  const { error: erroLimpeza } = await ctx.supabase
    .from('promotion_targets')
    .delete()
    .eq('promotion_id', promotionId);

  if (erroLimpeza) throw new ApiError(400, 'PROMOTION_TARGET_FAILED', erroLimpeza.message);

  const { error: erroAlvo } = await ctx.supabase.from('promotion_targets').insert({
    promotion_id: promotionId,
    escopo: dados.escopo ?? 'produto',
    target_id: dados.alvoId,
  });

  if (erroAlvo) throw new ApiError(400, 'PROMOTION_TARGET_FAILED', erroAlvo.message);

  return Response.json({ ok: true, id: promotionId });
});

export const PATCH = withAuth(['owner', 'manager'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const { id, ativa } = body as { id?: string; ativa?: boolean };

  if (!id || typeof ativa !== 'boolean') {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Informe a promoção e o estado.');
  }

  const { error } = await ctx.supabase
    .from('promotions')
    .update({ ativa, atualizado_em: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', ctx.tenantId);

  if (error) throw new ApiError(400, 'PROMOTION_UPDATE_FAILED', error.message);

  return Response.json({ ok: true });
});

export const DELETE = withAuth(['owner', 'manager'], async (req, ctx) => {
  const url = new URL(req.url);
  const id = url.searchParams.get('id');

  if (!id) throw new ApiError(400, 'VALIDATION_ERROR', 'Informe a promoção.');

  const { count } = await ctx.supabase
    .from('sale_items')
    .select('id', { count: 'exact', head: true })
    .eq('promotion_id', id);

  if ((count ?? 0) > 0) {
    throw new ApiError(
      409,
      'PROMOTION_HAS_SALES',
      'Esta promoção já tem vendas. Pause em vez de excluir, para não perder o histórico.'
    );
  }

  const { error } = await ctx.supabase
    .from('promotions')
    .delete()
    .eq('id', id)
    .eq('tenant_id', ctx.tenantId);

  if (error) throw new ApiError(400, 'PROMOTION_DELETE_FAILED', error.message);

  return Response.json({ ok: true });
});
