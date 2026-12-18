import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';

const schema = z.object({ planoId: z.enum(['essencial', 'pro', 'scale']) });

export const POST = withAuth(['owner'], async (req, ctx) => {
  const corpo = await req.json().catch(() => null);
  const entrada = schema.safeParse(corpo);

  if (!entrada.success) {
    return Response.json({ code: 'VALIDATION_ERROR', message: 'Plano inválido.' }, { status: 422 });
  }

  const { error } = await ctx.supabase.rpc('escolher_plano_trial', {
    p_tenant_id: ctx.tenantId,
    p_plano: entrada.data.planoId,
  });

  if (error) {
    return Response.json({ code: 'PLAN_CHOICE_FAILED', message: error.message }, { status: 400 });
  }

  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
});
