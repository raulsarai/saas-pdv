import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export const POST = withAuth<{ id: string }>(['owner'], async (req, ctx) => {
  const id = z.string().uuid().safeParse(ctx.params.id);

  if (!id.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Identificador da venda inválido.');
  }

  const corpo = (await req.json().catch(() => ({}))) as { reason?: unknown };
  const motivo = typeof corpo.reason === 'string' ? corpo.reason.trim().slice(0, 300) : '';

  const { error } = await ctx.supabase.rpc('reopen_sale', {
    p_tenant_id: ctx.tenantId,
    p_sale_id: id.data,
    p_reason: motivo,
  });

  if (error) {
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(403, 'FORBIDDEN', 'Somente o proprietário reabre vendas canceladas.');
    }

    if (
      error.message.includes('Informe') ||
      error.message.includes('Estoque insuficiente') ||
      error.message.includes('não está cancelada') ||
      error.message.includes('não encontrada')
    ) {
      throw new ApiError(422, 'REOPEN_REJECTED', error.message);
    }

    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'reopenSale', message: error.message }),
    );
    throw new ApiError(400, 'REOPEN_FAILED', 'Não foi possível reabrir a venda.');
  }

  return Response.json({ ok: true, requestId: ctx.requestId });
});
