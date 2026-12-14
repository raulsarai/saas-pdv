import { withAuth } from '@/server/http/with-auth';
import { ApiError, parseJsonBody } from '@/server/http/api-error';
import { inviteSchema } from '@/server/modules/team';
import { adminClient } from '@/server/supabase-admin';

export const POST = withAuth(['owner'], async (req, ctx) => {
  const body = await parseJsonBody(req);
  const parsed = inviteSchema.safeParse(body);

  if (!parsed.success) {
    const primeiro = parsed.error.issues[0]?.message ?? 'Dados inválidos.';
    throw new ApiError(400, 'VALIDATION_ERROR', primeiro);
  }

  const admin = adminClient();

  if (!admin) {
    throw new ApiError(500, 'NO_SERVICE_KEY', 'Servidor sem chave de serviço configurada.');
  }

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
  const email = parsed.data.email.toLowerCase();

  const { error: erroConta } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${site}/redefinir-senha`,
  });

  if (erroConta) {
    const mensagem = erroConta.message.toLowerCase();

    if (!mensagem.includes('already been registered')) {
      throw new ApiError(400, 'INVITE_FAILED', erroConta.message);
    }
  }

  const { error: erroEquipe } = await ctx.supabase.rpc('invite_team_member', {
    p_tenant_id: ctx.tenantId,
    p_email: email,
    p_role: parsed.data.role,
  });

  if (erroEquipe) {
    if (erroEquipe.message.includes('já faz parte')) {
      throw new ApiError(409, 'MEMBER_EXISTS', 'Esta pessoa já faz parte da equipe.');
    }
    throw new ApiError(400, 'TEAM_INVITE_FAILED', erroEquipe.message);
  }

  return Response.json({ ok: true, requestId: ctx.requestId }, { status: 201 });
});
