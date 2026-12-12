import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const url = new URL(req.url);
  const nome = (url.searchParams.get('nome') ?? '').trim().slice(0, 120);

  if (!nome) {
    throw new ApiError(400, 'NAME_REQUIRED', 'Informe o cliente para consultar o cashback.');
  }

  const { data, error } = await ctx.supabase.rpc('saldo_cashback_por_nome', { p_nome: nome });

  if (error) {
    throw new ApiError(500, 'CASHBACK_READ_FAILED', 'Não foi possível consultar o cashback.');
  }

  return Response.json(
    { saldo: Number(data ?? 0) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
});
