import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { inviteMember, inviteSchema } from '@/server/modules/team';

export const POST = withAuth(['owner'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = inviteSchema.safeParse(body);

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Dados inválidos.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro);
  }

  await inviteMember(ctx, parsed.data);

  return Response.json({ ok: true, requestId: ctx.requestId }, { status: 201 });
});
