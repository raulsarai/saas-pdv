import { withPlatformAdmin } from '@/server/http/with-platform-admin';

export const GET = withPlatformAdmin(async (_req, ctx) => {
  return Response.json(
    { plataforma: true, email: ctx.email, userId: ctx.userId },
    { headers: { 'Cache-Control': 'no-store' } }
  );
});
