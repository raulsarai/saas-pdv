import { withAuth } from '@/server/http/with-auth';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const { data: tenant } = await ctx.supabase
    .from('tenants')
    .select('id, name, slug, slogan, logo_url')
    .eq('id', ctx.tenantId)
    .single();

  return Response.json({
    userId: ctx.userId,
    role: ctx.role,
    tenant,
    requestId: ctx.requestId,
  });
});
