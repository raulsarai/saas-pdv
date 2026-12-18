import { withPlatformStaff } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';
import { LIMITES, type Plano } from '@/app/lib/planos';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLANOS: Plano[] = ['essencial', 'pro', 'scale'];

export const GET = withPlatformStaff<{ id: string }>(async (_req, ctx) => {
  const { id } = ctx.params;

  if (!UUID.test(id)) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Loja inválida.');
  }

  const [raiox, notas, flags] = await Promise.all([
    ctx.supabase.rpc('admin_raiox', { p_tenant_id: id }),
    ctx.supabase.rpc('admin_notas', { p_tenant_id: id }),
    ctx.supabase.rpc('admin_flags_loja', { p_tenant_id: id }),
  ]);

  if (raiox.error) {
    if (raiox.error.message.includes('não encontrada')) {
      throw new ApiError(404, 'TENANT_NOT_FOUND', 'Loja não encontrada.');
    }

    console.error(JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'admin.raiox', message: raiox.error.message }));
    throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar a loja.');
  }

  const dados = raiox.data as { plano_efetivo: string; limite_operadores: number | null } & Record<string, unknown>;
  const plano: Plano = PLANOS.includes(dados.plano_efetivo as Plano) ? (dados.plano_efetivo as Plano) : 'essencial';

  return Response.json(
    {
      papel: ctx.papel,
      ...dados,
      notas: notas.data ?? [],
      flags: flags.data ?? [],
      limites: {
        produtos: LIMITES.produtos[plano],
        clientes: LIMITES.clientes[plano],
        fotosPorProduto: LIMITES.fotosPorProduto[plano],
        operadores: dados.limite_operadores,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
});
