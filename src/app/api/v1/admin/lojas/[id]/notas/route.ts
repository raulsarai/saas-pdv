import { z } from 'zod';
import { withPlatformStaff } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const schema = z.object({
  texto: z.string().trim().min(1, 'Escreva a nota.').max(2000, 'A nota passa de 2000 caracteres.'),
});

export const POST = withPlatformStaff<{ id: string }>(async (req, ctx) => {
  const { id } = ctx.params;

  if (!UUID.test(id)) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Loja inválida.');
  }

  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const { error } = await ctx.supabase.rpc('admin_nota_adicionar', {
    p_tenant_id: id,
    p_texto: entrada.data.texto,
  });

  if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

  return Response.json({ ok: true });
});
