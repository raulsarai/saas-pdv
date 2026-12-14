import { createClient } from '@supabase/supabase-js';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

type Membro = { user_id: string; email: string; role: 'owner' | 'manager' | 'cashier' };

export async function membrosDaEquipe(ctx: AuthContext) {
  const { data, error } = await ctx.supabase.rpc('list_team_members', {
    p_tenant_id: ctx.tenantId,
  });

  if (error) {
    throw new ApiError(500, 'TEAM_READ_FAILED', 'Não foi possível ler a equipe.');
  }

  return (data ?? []) as Membro[];
}

export async function verificarAdministrador(
  ctx: AuthContext,
  email: string,
  senha: string,
) {
  if (!email.trim() || !senha) {
    throw new ApiError(422, 'AUTH_REQUIRED', 'Informe o e-mail e a senha do administrador.');
  }

  const membros = await membrosDaEquipe(ctx);
  const alvo = membros.find(
    (item) => item.email.trim().toLowerCase() === email.trim().toLowerCase(),
  );

  if (!alvo) {
    throw new ApiError(403, 'NOT_ADMIN', 'Esta pessoa não faz parte da equipe.');
  }

  if (alvo.role !== 'owner' && alvo.role !== 'manager') {
    throw new ApiError(403, 'NOT_ADMIN', 'Somente proprietário ou gerente autoriza este desconto.');
  }

  const cliente = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const { data, error } = await cliente.auth.signInWithPassword({
    email: alvo.email,
    password: senha,
  });

  if (error || !data.user || data.user.id !== alvo.user_id) {
    throw new ApiError(403, 'WRONG_PASSWORD', 'Senha do administrador incorreta.');
  }

  return { id: alvo.user_id, email: alvo.email, role: alvo.role };
}

export async function existeFuncionario(ctx: AuthContext) {
  const membros = await membrosDaEquipe(ctx);

  return membros.some((item) => item.role !== 'owner');
}

function buscarRegra(valor: unknown, profundidade = 0): boolean | undefined {
  if (profundidade > 6 || valor === null || typeof valor !== 'object') return undefined;

  const objeto = valor as Record<string, unknown>;

  if (typeof objeto.gerenteAutorizaCortesia === 'boolean') {
    return objeto.gerenteAutorizaCortesia;
  }

  for (const item of Object.values(objeto)) {
    const achado = buscarRegra(item, profundidade + 1);

    if (achado !== undefined) return achado;
  }

  return undefined;
}

export async function gerentePodeCortesia(ctx: AuthContext) {
  const { data } = await ctx.supabase
    .from('store_settings')
    .select('*')
    .eq('tenant_id', ctx.tenantId)
    .maybeSingle();

  return buscarRegra(data) ?? true;
}
