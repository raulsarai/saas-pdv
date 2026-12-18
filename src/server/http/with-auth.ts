import { NextRequest, connection } from 'next/server';
import { createServerSupabaseClient } from '@/app/lib/supabase/server';
import { ApiError, handleApiError } from './api-error';
import { exigirPlanoDaRota } from '@/server/modules/plan-guard';
import { exigirEstagioDaRota } from '@/server/modules/cobranca-guard';

export type MemberRole = 'owner' | 'manager' | 'cashier';

export interface AuthContext<TParams = Record<string, string>> {
  userId: string;
  tenantId: string;
  role: MemberRole;
  restrictedProfessionalId: string | null;
  requestId: string;
  params: TParams;
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>;
}

type RouteContext<TParams> = {
  params: Promise<TParams>;
};

type AuthenticatedHandler<TParams> = (
  req: NextRequest,
  ctx: AuthContext<TParams>
) => Promise<Response>;

export function withAuth<TParams = Record<string, string>>(
  allowedRoles: MemberRole[],
  handler: AuthenticatedHandler<TParams>
) {
  return async (req: NextRequest, routeContext?: RouteContext<TParams>) => {
    await connection();

    const requestId = crypto.randomUUID();

    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Sessão inválida ou expirada.');
      }

      const { data: nivel } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

      if (nivel?.nextLevel === 'aal2' && nivel.currentLevel !== 'aal2') {
        throw new ApiError(
          401,
          'MFA_REQUIRED',
          'Confirme o código de verificação em duas etapas para continuar.'
        );
      }

      const requestedTenantId =
        req.headers.get('x-tenant-id') ?? req.cookies.get('active_tenant_id')?.value;

      let query = supabase
        .from('tenant_members')
        .select('tenant_id, role, tenants(inactive_at)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });

      if (requestedTenantId) {
        query = query.eq('tenant_id', requestedTenantId);
      }

      const { data: memberships, error: memberError } = await query.limit(1);
      let membership = memberships?.[0];
      let somenteLeitura = false;

      // Modo suporte: quem não é da loja, mas tem uma sessão de suporte ativa, entra somente para leitura.
      if (!membership && !memberError) {
        const { data: sessaoSuporte } = await supabase.rpc('suporte_sessao_ativa');
        const sessao = Array.isArray(sessaoSuporte) ? sessaoSuporte[0] : sessaoSuporte;

        if (sessao?.tenant_id) {
          membership = { tenant_id: sessao.tenant_id, role: 'owner', tenants: [] };
          somenteLeitura = true;
        }
      }

      if (somenteLeitura && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        throw new ApiError(
          403,
          'SUPPORT_READ_ONLY',
          'Modo suporte: somente leitura. Encerre o modo suporte para voltar ao painel.'
        );
      }

      if (memberError || !membership) {
        throw new ApiError(403, 'TENANT_NOT_FOUND', 'Usuário sem loja vinculada.');
      }

      const role = membership.role as MemberRole;

      const lojaRelacionada = (
        membership as {
          tenants?: { inactive_at: string | null } | { inactive_at: string | null }[] | null;
        }
      ).tenants;
      const inativaEm = Array.isArray(lojaRelacionada)
        ? lojaRelacionada[0]?.inactive_at
        : lojaRelacionada?.inactive_at;

      if (inativaEm) {
        throw new ApiError(403, 'TENANT_INACTIVE', 'Esta conta está desativada. Fale com o suporte.');
      }

      if (!allowedRoles.includes(role)) {
        throw new ApiError(403, 'FORBIDDEN', 'Permissão insuficiente para esta ação.');
      }

      await exigirPlanoDaRota(req.method, req.nextUrl.pathname, membership.tenant_id);
      if (!somenteLeitura) await exigirEstagioDaRota(req.method, req.nextUrl.pathname, membership.tenant_id);

      let restrictedProfessionalId: string | null = null;

      if (role !== 'owner' && role !== 'manager') {
        const { data: prof } = await supabase
          .from('professionals')
          .select('id')
          .eq('tenant_id', membership.tenant_id)
          .eq('member_user_id', user.id)
          .maybeSingle();

        restrictedProfessionalId = (prof as { id: string } | null)?.id ?? null;
      }

      const params = routeContext?.params ? await routeContext.params : ({} as TParams);

      return await handler(req, {
        userId: user.id,
        tenantId: membership.tenant_id,
        role,
        restrictedProfessionalId,
        requestId,
        params,
        supabase,
      });
    } catch (error) {
      return handleApiError(error, requestId);
    }
  };
}
