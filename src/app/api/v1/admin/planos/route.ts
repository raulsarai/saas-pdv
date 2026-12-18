import { z } from 'zod';
import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

export const GET = withPlatformAdmin(async (_req, ctx) => {
  const { data, error } = await ctx.supabase.rpc('admin_planos');

  if (error) throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar os planos.');

  return Response.json({ planos: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
});

const schema = z.object({
  id: z.enum(['essencial', 'pro', 'scale']),
  nome: z.string().trim().min(2, 'Informe o nome.').max(40),
  precoMensal: z.number().min(5, 'O preço mensal mínimo é R$ 5,00.').max(5000),
  precoAnualMensal: z.number().min(5, 'O preço do plano anual mínimo é R$ 5,00.').max(5000),
});

export const POST = withPlatformAdmin(async (req, ctx) => {
  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const { error } = await ctx.supabase.rpc('admin_plano_salvar', {
    p_id: entrada.data.id,
    p_nome: entrada.data.nome,
    p_preco_mensal: entrada.data.precoMensal,
    p_preco_anual_mensal: entrada.data.precoAnualMensal,
  });

  if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

  return Response.json({ ok: true });
});
