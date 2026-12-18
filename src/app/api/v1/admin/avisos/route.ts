import { z } from 'zod';
import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

export const GET = withPlatformAdmin(async (_req, ctx) => {
  const { data, error } = await ctx.supabase.rpc('admin_avisos');

  if (error) throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar os avisos.');

  return Response.json({ avisos: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
});

const schema = z.discriminatedUnion('acao', [
  z.object({
    acao: z.literal('criar'),
    titulo: z.string().trim().min(2, 'Informe o título.').max(120),
    mensagem: z.string().trim().min(2, 'Informe a mensagem.').max(600),
    tipo: z.enum(['info', 'aviso', 'manutencao', 'novidade']),
    plano: z.enum(['essencial', 'pro', 'scale']).nullable(),
    slug: z.string().trim().max(60).nullable(),
    link: z.string().trim().max(300).nullable(),
    inicio: z.string().nullable(),
    fim: z.string().nullable(),
  }),
  z.object({ acao: z.literal('alternar'), id: z.string().uuid(), ativo: z.boolean() }),
  z.object({ acao: z.literal('excluir'), id: z.string().uuid() }),
]);

function dataHora(valor: string | null) {
  if (!valor) return null;

  const data = new Date(valor);

  return Number.isNaN(data.getTime()) ? null : data.toISOString();
}

export const POST = withPlatformAdmin(async (req, ctx) => {
  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const dados = entrada.data;

  if (dados.acao === 'alternar') {
    const { error } = await ctx.supabase.rpc('admin_aviso_alternar', { p_id: dados.id, p_ativo: dados.ativo });

    if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

    return Response.json({ ok: true });
  }

  if (dados.acao === 'excluir') {
    const { error } = await ctx.supabase.rpc('admin_aviso_excluir', { p_id: dados.id });

    if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

    return Response.json({ ok: true });
  }

  const { error } = await ctx.supabase.rpc('admin_aviso_criar', {
    p_titulo: dados.titulo,
    p_mensagem: dados.mensagem,
    p_tipo: dados.tipo,
    p_alvo_plano: dados.plano,
    p_slug: dados.slug,
    p_link: dados.link,
    p_inicio: dataHora(dados.inicio),
    p_fim: dataHora(dados.fim),
  });

  if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

  return Response.json({ ok: true });
});
