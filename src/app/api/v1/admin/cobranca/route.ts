import { withPlatformStaff } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

export const GET = withPlatformStaff(async (_req, ctx) => {
  const { data, error } = await ctx.supabase.rpc('admin_inadimplencia');

  if (error) {
    console.error(JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'admin.cobranca', message: error.message }));
    throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar a cobrança.');
  }

  return Response.json({ papel: ctx.papel, linhas: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
});
