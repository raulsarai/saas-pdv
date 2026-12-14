import { z } from 'zod';
import { withAuth } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { getAvailability } from '@/server/modules/appointments';

export const GET = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const url = new URL(req.url);
  const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(url.searchParams.get('date'));
  const professionalId = z.string().uuid().safeParse(url.searchParams.get('professionalId'));
  const serviceIds = (url.searchParams.get('serviceIds') ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (!date.success || !professionalId.success || serviceIds.length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Informe a data, o profissional e pelo menos um serviço.');
  }

  const dados = await getAvailability(ctx, {
    date: date.data,
    professionalId: professionalId.data,
    serviceIds,
  });

  return Response.json(dados, { headers: { 'Cache-Control': 'no-store' } });
});
