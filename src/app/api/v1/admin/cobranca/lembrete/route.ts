import { z } from 'zod';
import { withPlatformStaff } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

const schema = z.object({
  tenantId: z
    .string()
    .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Loja inválida.'),
});

export const POST = withPlatformStaff(async (req, ctx) => {
  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const { error } = await ctx.supabase.rpc('admin_enviar_lembrete', {
    p_tenant_id: entrada.data.tenantId,
    p_url: new URL(req.url).origin,
  });

  if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

  return Response.json({ ok: true });
});
