import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';
import { adminClient } from '@/server/supabase-admin';
import { exportarLoja } from '@/server/modules/admin-exportar';

export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const GET = withPlatformAdmin<{ id: string }>(async (_req, ctx) => {
  const { id } = ctx.params;

  if (!UUID.test(id)) throw new ApiError(422, 'VALIDATION_ERROR', 'Loja inválida.');

  let resultado: Awaited<ReturnType<typeof exportarLoja>>;

  try {
    resultado = await exportarLoja(id);
  } catch (erro) {
    console.error(
      JSON.stringify({
        level: 'ERROR',
        requestId: ctx.requestId,
        where: 'admin.exportar',
        message: erro instanceof Error ? erro.message : 'falha',
      })
    );

    throw new ApiError(500, 'EXPORT_FAILED', 'Não foi possível gerar a exportação.');
  }

  if (!resultado) throw new ApiError(404, 'TENANT_NOT_FOUND', 'Loja não encontrada.');

  await adminClient()
    ?.from('admin_audit')
    .insert({
      admin_user_id: ctx.userId,
      tenant_id: id,
      action: 'exportar_dados',
      details: { linhas: resultado.contagem },
    });

  const nome = `lumospdv-${resultado.slug}-${resultado.geradoEm.slice(0, 10)}.zip`;

  return new Response(resultado.zip as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${nome}"`,
      'Cache-Control': 'no-store',
    },
  });
});
