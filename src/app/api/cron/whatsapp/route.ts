import { NextResponse } from 'next/server';
import { adminClient } from '@/server/supabase-admin';
import { enviarTexto, type WhatsAppConfig } from '@/server/modules/whatsapp';

export async function GET(request: Request) {
  const segredo = request.headers.get('x-cron-secret');

  if (!process.env.CRON_SECRET || segredo !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const admin = adminClient();

  if (!admin) {
    return NextResponse.json({ error: 'Servidor sem chave de serviço.' }, { status: 500 });
  }

  const lembretes = await admin.rpc('enqueue_reminders');
  const espera = await admin.rpc('enqueue_waitlist_offers');

  const { data: pendentes } = await admin
    .from('notification_outbox')
    .select('id, tenant_id, destination, body, attempts')
    .eq('channel', 'whatsapp')
    .eq('status', 'pending')
    .lte('scheduled_for', new Date().toISOString())
    .lt('attempts', 3)
    .order('scheduled_for')
    .limit(100);

  const resultado = {
    lembretes: lembretes.data ?? 0,
    lista_espera: espera.data ?? 0,
    enviados: 0,
    falhas: 0,
    ignorados: 0,
  };

  const cache = new Map<string, WhatsAppConfig | null>();

  for (const mensagem of pendentes ?? []) {
    if (!cache.has(mensagem.tenant_id)) {
      const { data: config } = await admin
        .from('whatsapp_settings')
        .select('base_url, instance, enabled, daily_limit')
        .eq('tenant_id', mensagem.tenant_id)
        .maybeSingle();

      if (!config?.enabled) {
        cache.set(mensagem.tenant_id, null);
      } else {
        const { data: chave } = await admin.rpc('get_whatsapp_secret', {
          p_tenant_id: mensagem.tenant_id,
        });

        cache.set(
          mensagem.tenant_id,
          chave
            ? { baseUrl: config.base_url, instance: config.instance, apiKey: chave as string }
            : null,
        );
      }
    }

    const config = cache.get(mensagem.tenant_id);

    if (!config) {
      resultado.ignorados += 1;
      continue;
    }

    try {
      const envio = await enviarTexto(config, mensagem.destination, mensagem.body);

      await admin
        .from('notification_outbox')
        .update({
          status: 'sent',
          sent_at: new Date().toISOString(),
          attempts: (mensagem.attempts ?? 0) + 1,
          provider_id: envio.id,
          error: null,
        })
        .eq('id', mensagem.id);

      resultado.enviados += 1;
    } catch (falha) {
      const tentativas = (mensagem.attempts ?? 0) + 1;

      await admin
        .from('notification_outbox')
        .update({
          status: tentativas >= 3 ? 'failed' : 'pending',
          attempts: tentativas,
          error: falha instanceof Error ? falha.message : 'Erro desconhecido',
        })
        .eq('id', mensagem.id);

      resultado.falhas += 1;
    }
  }

  return NextResponse.json(resultado);
}
