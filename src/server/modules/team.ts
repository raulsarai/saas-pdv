import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

const papel = z.enum(['owner', 'manager', 'cashier']);

export const inviteSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.').max(160),
  role: papel,
});

export const roleSchema = z.object({ role: papel });

type MembroRow = {
  user_id: string;
  email: string;
  role: 'owner' | 'manager' | 'cashier';
  joined_at: string;
};

export async function getTeam(ctx: AuthContext) {
  const { data, error } = await ctx.supabase.rpc('list_team_members', {
    p_tenant_id: ctx.tenantId,
  });

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'getTeam', message: error.message })
    );
    throw new ApiError(500, 'TEAM_READ_FAILED', 'Não foi possível ler a equipe.');
  }

  const membros = ((data ?? []) as MembroRow[]).map((item) => ({
    userId: item.user_id,
    email: item.email,
    role: item.role,
    desde: item.joined_at,
  }));

  return { membros };
}

export async function inviteMember(ctx: AuthContext, input: z.infer<typeof inviteSchema>) {
  const { error } = await ctx.supabase.rpc('invite_team_member', {
    p_tenant_id: ctx.tenantId,
    p_email: input.email,
    p_role: input.role,
  });

  if (error) {
    if (error.message.includes('já faz parte')) {
      throw new ApiError(409, 'MEMBER_EXISTS', 'Esta pessoa já faz parte da equipe.');
    }
    if (error.message.includes('Nenhuma conta')) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'Nenhuma conta com este e-mail.');
    }
    if (error.message.includes('proprietário')) {
      throw new ApiError(403, 'FORBIDDEN', 'Somente o proprietário pode convidar.');
    }
    throw new ApiError(400, 'TEAM_INVITE_FAILED', error.message);
  }
}

export async function updateMemberRole(
  ctx: AuthContext,
  userId: string,
  input: z.infer<typeof roleSchema>
) {
  const { error } = await ctx.supabase.rpc('update_team_member_role', {
    p_tenant_id: ctx.tenantId,
    p_user_id: userId,
    p_role: input.role,
  });

  if (error) {
    if (error.message.includes('pelo menos um proprietário')) {
      throw new ApiError(409, 'LAST_OWNER', 'A loja precisa de pelo menos um proprietário.');
    }
    if (error.message.includes('proprietário')) {
      throw new ApiError(403, 'FORBIDDEN', 'Somente o proprietário altera papéis.');
    }
    throw new ApiError(400, 'TEAM_ROLE_FAILED', error.message);
  }
}

export async function removeMember(ctx: AuthContext, userId: string) {
  const { error } = await ctx.supabase.rpc('remove_team_member', {
    p_tenant_id: ctx.tenantId,
    p_user_id: userId,
  });

  if (error) {
    if (error.message.includes('si mesmo')) {
      throw new ApiError(422, 'REMOVE_SELF', 'Você não pode remover a si mesmo.');
    }
    if (error.message.includes('pelo menos um proprietário')) {
      throw new ApiError(409, 'LAST_OWNER', 'A loja precisa de pelo menos um proprietário.');
    }
    if (error.message.includes('proprietário')) {
      throw new ApiError(403, 'FORBIDDEN', 'Somente o proprietário remove membros.');
    }
    throw new ApiError(400, 'TEAM_REMOVE_FAILED', error.message);
  }
}
