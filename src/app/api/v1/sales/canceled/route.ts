import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { listarCancelamentos } from '@/server/modules/sale-cancel';

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.');
const consulta = z.object({ de: data.optional(), ate: data.optional() });

export const GET = withAuth(['owner', 'manager'], async (req, ctx) => {
  const parsed = consulta.safeParse(Object.fromEntries(new URL(req.url).searchParams));

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Período inválido.');
  }

  const dados = await listarCancelamentos(ctx, parsed.data);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});
