import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

const CHAVE = /^[tp]:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const GET = withPlatformAdmin(async (req, ctx) => {
  const chave = new URL(req.url).searchParams.get('chave') ?? '';

  if (!CHAVE.test(chave)) throw new ApiError(422, 'VALIDATION_ERROR', 'Lead inválido.');

  const { data, error } = await ctx.supabase.rpc('admin_lead_detalhe', { p_lead_key: chave });

  if (error) throw new ApiError(404, 'LEAD_NOT_FOUND', error.message);

  return Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
});
