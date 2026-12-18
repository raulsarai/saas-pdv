import { z } from 'zod';
import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';
import { alterarPlano, aplicarDesconto, removerDesconto } from '@/server/modules/admin-cobranca';

const schema = z.object({
  tenantId: z
    .string()
    .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Loja inválida.'),
  acao: z.enum([
    'estender_trial',
    'isentar',
    'inativar',
    'reativar',
    'zerar',
    'alterar_plano',
    'aplicar_desconto',
    'remover_desconto',
  ]),
  dias: z.number().int().min(1).max(365).optional(),
  motivo: z.string().trim().max(300).optional(),
  confirmacao: z.string().trim().max(80).optional(),
  forcar: z.boolean().optional(),
  plano: z.enum(['essencial', 'pro', 'scale']).optional(),
  pct: z.number().min(1, 'O desconto mínimo é 1%.').max(90, 'O desconto máximo é 90%.').optional(),
  meses: z.number().int().min(1).max(24).nullable().optional(),
});

export const POST = withPlatformAdmin(async (req, ctx) => {
  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const { tenantId, acao, dias, motivo, confirmacao, forcar, plano, pct, meses } = entrada.data;
  const quem = { userId: ctx.userId, requestId: ctx.requestId };

  if (acao === 'estender_trial') {
    const { data, error } = await ctx.supabase.rpc('admin_estender_trial', {
      p_tenant_id: tenantId,
      p_dias: dias ?? 14,
    });

    if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

    return Response.json({ ok: true, trialFim: data });
  }

  if (acao === 'isentar') {
    const { error } = await ctx.supabase.rpc('admin_isentar', { p_tenant_id: tenantId });

    if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

    return Response.json({ ok: true });
  }

  if (acao === 'inativar') {
    const { error } = await ctx.supabase.rpc('admin_inativar_loja', {
      p_tenant_id: tenantId,
      p_motivo: motivo ?? null,
    });

    if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

    return Response.json({ ok: true });
  }

  if (acao === 'reativar') {
    const { error } = await ctx.supabase.rpc('admin_reativar_loja', { p_tenant_id: tenantId });

    if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

    return Response.json({ ok: true });
  }

  if (acao === 'alterar_plano') {
    if (!plano) throw new ApiError(422, 'VALIDATION_ERROR', 'Escolha o plano.');

    return Response.json({ ok: true, ...(await alterarPlano(quem, tenantId, plano)) });
  }

  if (acao === 'aplicar_desconto') {
    if (!pct) throw new ApiError(422, 'VALIDATION_ERROR', 'Informe o desconto.');
    if (!motivo || motivo.length < 3) throw new ApiError(422, 'VALIDATION_ERROR', 'Informe o motivo do desconto.');

    return Response.json({ ok: true, ...(await aplicarDesconto(quem, tenantId, pct, meses ?? null, motivo)) });
  }

  if (acao === 'remover_desconto') {
    await removerDesconto(quem, tenantId);

    return Response.json({ ok: true });
  }

  const { data, error } = await ctx.supabase.rpc('admin_zerar_dados', {
    p_tenant_id: tenantId,
    p_confirmacao: confirmacao ?? '',
    p_forcar: forcar === true,
  });

  if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

  return Response.json({ ok: true, apagados: data });
});
