import { z } from 'zod';
import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const schema = z.object({
  chave: z.string().trim().min(3).max(41),
  ativa: z.boolean(),
});

export const POST = withPlatformAdmin<{ id: string }>(async (req, ctx) => {
  const { id } = ctx.params;

  if (!UUID.test(id)) throw new ApiError(422, 'VALIDATION_ERROR', 'Loja inválida.');

  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json({ code: 'VALIDATION_ERROR', message: 'Dados inválidos.' }, { status: 422 });
  }

  const { error } = await ctx.supabase.rpc('admin_flag_loja', {
    p_tenant_id: id,
    p_chave: entrada.data.chave,
    p_ativa: entrada.data.ativa,
  });

  if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

  return Response.json({ ok: true });
});
