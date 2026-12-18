import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { adminClient } from '@/server/supabase-admin';

const schema = z.object({
  codigo: z.string().trim().min(1, 'Informe o cupom.').max(40),
});

export const POST = withAuth(['owner'], async (req, ctx) => {
  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const admin = adminClient();

  if (!admin) throw new ApiError(500, 'ADMIN_CLIENT_MISSING', 'Não foi possível validar o cupom.');

  const { data, error } = await admin.rpc('cupom_validar', {
    p_codigo: entrada.data.codigo,
    p_tenant_id: ctx.tenantId,
  });

  if (error || !data) throw new ApiError(422, 'COUPON_INVALID', error?.message ?? 'Cupom inválido.');

  const cupom = data as { codigo: string; pct: number; meses: number | null };

  return Response.json({ codigo: cupom.codigo, pct: Number(cupom.pct), meses: cupom.meses });
});
