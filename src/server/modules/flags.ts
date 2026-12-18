import { adminClient } from '@/server/supabase-admin';

// Uso no servidor: if (await flagAtiva(ctx.tenantId, 'catalogo.novo-layout')) { ... }
export async function flagAtiva(tenantId: string, chave: string) {
  const admin = adminClient();

  if (!admin) return false;

  const { data, error } = await admin.rpc('flag_ativa', { p_tenant_id: tenantId, p_chave: chave });

  if (error) return false;

  return data === true;
}
