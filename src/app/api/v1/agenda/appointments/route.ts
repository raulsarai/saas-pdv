import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import {
  appointmentSchema,
  createAppointment,
  getHistory,
  listAppointments,
  rescheduleAppointment,
  rescheduleSchema,
} from '@/server/modules/appointments';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const url = new URL(req.url);
  const from = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(url.searchParams.get('from'));
  const to = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(url.searchParams.get('to'));

  if (!from.success || !to.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Informe o período (from e to) no formato AAAA-MM-DD.');
  }

  const historico = url.searchParams.get('historico');

  if (historico) {
    const id = z.string().uuid().safeParse(historico);

    if (!id.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Agendamento inválido.');

    return Response.json(await getHistory(ctx, id.data), { headers: { 'Cache-Control': 'no-store' } });
  }

  const dados = await listAppointments(ctx, {
    from: from.data,
    to: to.data,
    professionalId: url.searchParams.get('professionalId'),
    status: url.searchParams.get('status'),
  });

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});

export const POST = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = appointmentSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Agendamento inválido.');
  }

  const resultado = await createAppointment(ctx, parsed.data);

  return Response.json({ ok: true, ...resultado, requestId: ctx.requestId });
});

export const PUT = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = rescheduleSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Remarcação inválida.');
  }

  await rescheduleAppointment(ctx, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId });
});
