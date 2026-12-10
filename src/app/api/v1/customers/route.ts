import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { createCustomer, customerSchema, getCustomers } from '@/server/modules/customers';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const url = new URL(req.url);
  const busca = (url.searchParams.get('busca') ?? '').replace(/[%,()]/g, '').slice(0, 60);
  const dados = await getCustomers(ctx, busca);

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});

export const POST = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = customerSchema.safeParse(body);

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Dados do cliente inválidos.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro, parsed.error.flatten());
  }

  const { id } = await createCustomer(ctx, parsed.data);

  return Response.json({ ok: true, id, requestId: ctx.requestId }, { status: 201 });
});
