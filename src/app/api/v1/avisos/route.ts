import { withAuth } from '@/server/http/with-auth';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (_req, ctx) => {
  const { data, error } = await ctx.supabase.rpc('avisos_da_loja', { p_tenant_id: ctx.tenantId });

  if (error) return Response.json({ avisos: [] });

  return Response.json({ avisos: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
});
