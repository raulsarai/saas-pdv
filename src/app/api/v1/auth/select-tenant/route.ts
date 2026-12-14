import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';

const schema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/),
});

export const POST = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const parsed = schema.safeParse(await parseJsonBody(req));

  if (!parsed.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Loja inválida.');

  // As regras do banco só deixam ler lojas das quais o usuário é membro.
  const { data: tenant } = await ctx.supabase
    .from('tenants')
    .select('id')
    .eq('slug', parsed.data.slug)
    .maybeSingle();

  if (!tenant) {
    throw new ApiError(403, 'FORBIDDEN', 'Este usuário não tem acesso a esta loja.');
  }

  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';

  return Response.json(
    { ok: true, tenantId: (tenant as { id: string }).id, requestId: ctx.requestId },
    {
      headers: {
        'Set-Cookie': `active_tenant_id=${(tenant as { id: string }).id}; Path=/; Max-Age=2592000; SameSite=Lax${secure}`,
      },
    },
  );
});
