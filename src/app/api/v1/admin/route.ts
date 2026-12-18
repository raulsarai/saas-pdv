import { withPlatformStaff } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

export const GET = withPlatformStaff(async (_req, ctx) => {
  const ehAdmin = ctx.papel === 'admin';

  const [clientes, metricas, leads] = await Promise.all([
    ctx.supabase.rpc('admin_clientes'),
    ehAdmin ? ctx.supabase.rpc('admin_metricas') : Promise.resolve({ data: null, error: null }),
    ehAdmin ? ctx.supabase.rpc('admin_leads_origem') : Promise.resolve({ data: [], error: null }),
  ]);

  const erro = clientes.error ?? metricas.error ?? leads.error;

  if (erro) {
    console.error(JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'admin', message: erro.message }));
    throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar o painel.');
  }

  return Response.json(
    {
      email: ctx.email,
      papel: ctx.papel,
      metricas: metricas.data,
      clientes: clientes.data ?? [],
      leads: leads.data ?? [],
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
});
