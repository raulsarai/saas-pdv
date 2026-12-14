import { withAuth } from '@/server/http/with-auth';
import { parseJsonBody } from '@/server/http/api-error';
import { verificarAdministrador } from '@/server/modules/employee-discount';

export const POST = withAuth(['owner', 'manager', 'cashier'], async (req, ctx) => {
  const body = (await parseJsonBody(req)) as { email?: string; senha?: string };
  const admin = await verificarAdministrador(ctx, body.email ?? '', body.senha ?? '');

  return Response.json({ autorizadoPor: admin.id, email: admin.email, papel: admin.role });
});
