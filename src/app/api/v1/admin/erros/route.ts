import { z } from 'zod';
import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';
import { adminClient } from '@/server/supabase-admin';
import { processarEvento, registrarFalhaEvento, type EventoAsaas } from '@/server/modules/billing-webhook';

export const GET = withPlatformAdmin(async (req, ctx) => {
  const todos = new URL(req.url).searchParams.get('todos') === '1';

  const [eventos, resumo] = await Promise.all([
    ctx.supabase.rpc('admin_eventos_billing', { p_somente_problemas: !todos, p_limite: 150 }),
    ctx.supabase.rpc('admin_eventos_resumo'),
  ]);

  const erro = eventos.error ?? resumo.error;

  if (erro) {
    console.error(JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'admin.erros', message: erro.message }));
    throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar os eventos.');
  }

  return Response.json(
    { resumo: resumo.data, eventos: eventos.data ?? [] },
    { headers: { 'Cache-Control': 'no-store' } }
  );
});

const schema = z.object({
  id: z.string().min(1).max(120),
  acao: z.enum(['reprocessar', 'descartar']),
});

export const POST = withPlatformAdmin(async (req, ctx) => {
  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json({ code: 'VALIDATION_ERROR', message: 'Dados inválidos.' }, { status: 422 });
  }

  const admin = adminClient();

  if (!admin) throw new ApiError(500, 'ADMIN_CLIENT_MISSING', 'Chave de serviço ausente.');

  const { id, acao } = entrada.data;

  const { data: linha } = await admin.from('billing_events').select('payload, event').eq('id', id).maybeSingle();

  if (!linha) throw new ApiError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');

  if (acao === 'descartar') {
    await admin
      .from('billing_events')
      .update({ processado_em: new Date().toISOString(), erro: 'Descartado manualmente', erro_em: new Date().toISOString() })
      .eq('id', id);
  } else {
    try {
      await processarEvento((linha as { payload: EventoAsaas }).payload, { reprocessar: true });
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : 'erro desconhecido';

      await registrarFalhaEvento(id, mensagem).catch(() => undefined);

      throw new ApiError(502, 'REPROCESS_FAILED', 'Falhou de novo: ' + mensagem);
    }
  }

  await admin.from('admin_audit').insert({
    admin_user_id: ctx.userId,
    tenant_id: null,
    action: acao === 'descartar' ? 'descartar_evento' : 'reprocessar_evento',
    details: { evento: id, tipo: (linha as { event: string }).event },
  });

  return Response.json({ ok: true });
});
