import { NextRequest, connection } from 'next/server';
import { createServerSupabaseClient } from '@/app/lib/supabase/server';
import { ApiError, handleApiError } from './api-error';
import { adminClient } from '@/server/supabase-admin';

export type PapelPlataforma = 'admin' | 'suporte';

export interface PlatformContext<TParams = Record<string, string>> {
  userId: string;
  email: string;
  papel: PapelPlataforma;
  requestId: string;
  params: TParams;
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>;
}

export type PlatformAdminContext = PlatformContext;

type RouteContext<TParams> = {
  params: Promise<TParams>;
};

type Handler<TParams> = (req: NextRequest, ctx: PlatformContext<TParams>) => Promise<Response>;

function criar<TParams>(permitidos: PapelPlataforma[], handler: Handler<TParams>) {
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

      const admin = adminClient();

      if (!admin) {
        throw new ApiError(500, 'ADMIN_CHECK_FAILED', 'Não foi possível validar o acesso.');
      }

      let papel: PapelPlataforma | null = null;

      const completo = await admin.from('platform_admins').select('user_id, papel').eq('user_id', user.id).maybeSingle();

      if (!completo.error) {
        papel = completo.data ? ((completo.data as { papel: string }).papel === 'suporte' ? 'suporte' : 'admin') : null;
      } else {
        // Coluna "papel" ainda não existe (migration pendente): todos os cadastrados eram administradores.
        const simples = await admin.from('platform_admins').select('user_id').eq('user_id', user.id).maybeSingle();

        papel = simples.data ? 'admin' : null;
      }

      if (!papel || !permitidos.includes(papel)) {
        throw new ApiError(403, 'FORBIDDEN', 'Acesso restrito à administração da plataforma.');
      }

      const params = routeContext?.params ? await routeContext.params : ({} as TParams);

      return await handler(req, {
        userId: user.id,
        email: user.email ?? '',
        papel,
        requestId,
        params,
        supabase,
      });
    } catch (error) {
      return handleApiError(error, requestId);
    }
  };
}

// Administrador e suporte (leitura e notas).
export function withPlatformStaff<TParams = Record<string, string>>(handler: Handler<TParams>) {
  return criar<TParams>(['admin', 'suporte'], handler);
}

// Somente administrador (ações que alteram lojas, cobrança e dados).
export function withPlatformAdmin<TParams = Record<string, string>>(handler: Handler<TParams>) {
  return criar<TParams>(['admin'], handler);
}
