import { withPlatformStaff } from '@/server/http/with-platform-admin';

export const GET = withPlatformStaff(async (_req, ctx) => {
  return Response.json(
    { plataforma: true, papel: ctx.papel, email: ctx.email, userId: ctx.userId },
    { headers: { 'Cache-Control': 'no-store' } }
  );
});
