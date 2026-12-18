import { NextRequest, connection } from 'next/server';
import { createServerSupabaseClient } from '@/app/lib/supabase/server';
import { ApiError, handleApiError } from './api-error';
import { adminClient } from '@/server/supabase-admin';

export interface PlatformAdminContext {
  userId: string;
  email: string;
  requestId: string;
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>;
}

type Handler = (req: NextRequest, ctx: PlatformAdminContext) => Promise<Response>;

// Diferente do withAuth: não exige loja. Só exige conta em platform_admins.
export function withPlatformAdmin(handler: Handler) {
  return async (req: NextRequest) => {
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

      const { data: vinculo } = await admin
        .from('platform_admins')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!vinculo) {
        throw new ApiError(403, 'FORBIDDEN', 'Acesso restrito à administração da plataforma.');
      }

      return await handler(req, {
        userId: user.id,
        email: user.email ?? '',
        requestId,
        supabase,
      });
    } catch (error) {
      return handleApiError(error, requestId);
    }
  };
}
