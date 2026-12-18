import { withPlatformStaff } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

export const POST = withPlatformStaff(async (_req, ctx) => {
  const { error } = await ctx.supabase.rpc('admin_suporte_encerrar');

  if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

  return Response.json({ ok: true });
});
