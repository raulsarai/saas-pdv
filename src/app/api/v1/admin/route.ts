import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

export const GET = withPlatformAdmin(async (_req, ctx) => {
  const [metricas, clientes, leads] = await Promise.all([
    ctx.supabase.rpc('admin_metricas'),
    ctx.supabase.rpc('admin_clientes'),
    ctx.supabase.rpc('admin_leads_origem'),
  ]);

  const erro = metricas.error ?? clientes.error ?? leads.error;

  if (erro) {
    console.error(JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'admin', message: erro.message }));
    throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar o painel.');
  }

  return Response.json(
    {
      email: ctx.email,
      metricas: metricas.data,
      clientes: clientes.data ?? [],
      leads: leads.data ?? [],
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
});
