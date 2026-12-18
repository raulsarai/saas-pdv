import { z } from 'zod';
import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';

export const GET = withPlatformAdmin(async (_req, ctx) => {
  const { data, error } = await ctx.supabase.rpc('admin_cupons');

  if (error) throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar os cupons.');

  return Response.json({ cupons: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
});

const schema = z.discriminatedUnion('acao', [
  z.object({
    acao: z.literal('criar'),
    codigo: z.string().trim().min(3, 'Código muito curto.').max(30),
    pct: z.number().min(1, 'O desconto mínimo é 1%.').max(90, 'O desconto máximo é 90%.'),
    meses: z.number().int().min(1).max(24).nullable(),
    validoAte: z.string().nullable(),
    maxUsos: z.number().int().min(1).nullable(),
    nota: z.string().trim().max(200).optional(),
  }),
  z.object({
    acao: z.literal('alternar'),
    id: z.string().uuid(),
    ativo: z.boolean(),
  }),
]);

export const POST = withPlatformAdmin(async (req, ctx) => {
  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  if (entrada.data.acao === 'alternar') {
    const { error } = await ctx.supabase.rpc('admin_cupom_alternar', {
      p_id: entrada.data.id,
      p_ativo: entrada.data.ativo,
    });

    if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

    return Response.json({ ok: true });
  }

  const dados = entrada.data;

  const { error } = await ctx.supabase.rpc('admin_cupom_criar', {
    p_codigo: dados.codigo,
    p_pct: dados.pct,
    p_meses: dados.meses,
    p_valido_ate: dados.validoAte ? new Date(dados.validoAte + 'T23:59:59-03:00').toISOString() : null,
    p_max_usos: dados.maxUsos,
    p_nota: dados.nota ?? null,
  });

  if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

  return Response.json({ ok: true });
});
