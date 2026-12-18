import { z } from 'zod';
import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

export const GET = withPlatformAdmin(async (_req, ctx) => {
  const { data, error } = await ctx.supabase.rpc('admin_flags');

  if (error) throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar as flags.');

  return Response.json({ flags: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
});

const schema = z.discriminatedUnion('acao', [
  z.object({
    acao: z.literal('criar'),
    chave: z.string().trim().min(3, 'Chave muito curta.').max(41),
    nome: z.string().trim().min(2, 'Informe o nome.').max(80),
    descricao: z.string().trim().max(300).nullable(),
  }),
  z.object({ acao: z.literal('excluir'), chave: z.string().trim().min(3).max(41) }),
]);

export const POST = withPlatformAdmin(async (req, ctx) => {
  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const dados = entrada.data;

  if (dados.acao === 'excluir') {
    const { error } = await ctx.supabase.rpc('admin_flag_excluir', { p_chave: dados.chave });

    if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

    return Response.json({ ok: true });
  }

  const { error } = await ctx.supabase.rpc('admin_flag_criar', {
    p_chave: dados.chave,
    p_nome: dados.nome,
    p_descricao: dados.descricao,
  });

  if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

  return Response.json({ ok: true });
});
