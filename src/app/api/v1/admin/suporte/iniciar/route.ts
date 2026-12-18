import { z } from 'zod';
import { withPlatformStaff } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

const schema = z.object({
  tenantId: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Loja inválida.'),
  motivo: z.string().trim().min(10, 'Descreva o motivo do acesso (mínimo de 10 caracteres).').max(300),
});

export const POST = withPlatformStaff(async (req, ctx) => {
  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const { data, error } = await ctx.supabase.rpc('admin_suporte_iniciar', {
    p_tenant_id: entrada.data.tenantId,
    p_motivo: entrada.data.motivo,
  });

  if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

  const { data: loja } = await ctx.supabase.from('tenants').select('name').eq('id', entrada.data.tenantId).maybeSingle();

  return Response.json({ ok: true, ate: data, loja: (loja as { name?: string } | null)?.name ?? '' });
});
