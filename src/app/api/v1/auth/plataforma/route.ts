import { withPlatformStaff } from '@/server/http/with-platform-admin';

export const GET = withPlatformStaff(async (_req, ctx) => {
  // Registra o acesso ao painel (no máximo uma vez a cada 30 minutos por pessoa).
  await ctx.supabase.rpc('admin_registrar_acesso');

  return Response.json(
    { plataforma: true, papel: ctx.papel, email: ctx.email, userId: ctx.userId },
    { headers: { 'Cache-Control': 'no-store' } }
  );
});
