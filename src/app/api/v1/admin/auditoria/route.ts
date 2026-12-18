import { withPlatformStaff } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const GET = withPlatformStaff(async (req, ctx) => {
  const url = new URL(req.url);
  const origem = url.searchParams.get('origem') === 'lojas' ? 'lojas' : 'plataforma';
  const tenant = url.searchParams.get('loja');
  const acao = url.searchParams.get('acao')?.trim() || null;

  if (tenant && !UUID.test(tenant)) throw new ApiError(422, 'VALIDATION_ERROR', 'Loja inválida.');

  const { data, error } = await ctx.supabase.rpc('admin_auditoria', {
    p_origem: origem,
    p_tenant_id: tenant,
    p_acao: acao,
    p_limite: 200,
  });

  if (error) {
    console.error(JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'admin.auditoria', message: error.message }));
    throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar a auditoria.');
  }

  return Response.json({ origem, linhas: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
});
