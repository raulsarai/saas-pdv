import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import {
  commissionConfigSchema,
  getCommissions,
  hojeSaoPaulo,
  periodSchema,
  saveCommissionConfig,
} from '@/server/modules/commissions';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const url = new URL(req.url);
  const hoje = hojeSaoPaulo();

  const periodo = periodSchema.safeParse({
    de: url.searchParams.get('de') ?? `${hoje.slice(0, 7)}-01`,
    ate: url.searchParams.get('ate') ?? hoje,
  });

  if (!periodo.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Período inválido.', periodo.error.flatten());
  }

  const dados = await getCommissions(ctx, periodo.data.de, periodo.data.ate);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});

export const PUT = withAuth(['owner'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = commissionConfigSchema.safeParse(body);

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Regras inválidas.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro, parsed.error.flatten());
  }

  await saveCommissionConfig(ctx, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
