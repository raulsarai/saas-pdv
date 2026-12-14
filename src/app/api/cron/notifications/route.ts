import { adminClient } from '@/server/supabase-admin';

export const maxDuration = 60;

type Aviso = {
  id: string;
  channel: 'email' | 'whatsapp';
  kind: string;
  destination: string;
  subject: string;
  body: string;
  attempts: number;
};

async function enviarEmail(aviso: Aviso) {
  const chave = process.env.RESEND_API_KEY;

  if (!chave) return { skip: 'RESEND_API_KEY não configurada' };

  const resposta = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.NOTIFICATIONS_FROM ?? 'Agenda <onboarding@resend.dev>',
      to: [aviso.destination],
      subject: aviso.subject || 'Seu agendamento',
      text: aviso.body,
    }),
  });

  const corpo = await resposta.json().catch(() => null);

  if (!resposta.ok) throw new Error((corpo as { message?: string } | null)?.message ?? 'Falha no envio de e-mail.');

  return { id: (corpo as { id?: string } | null)?.id ?? '' };
}

async function enviarWhatsapp(aviso: Aviso) {
  const webhook = process.env.WHATSAPP_WEBHOOK_URL;

  if (webhook) {
    const resposta = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: aviso.destination, body: aviso.body, kind: aviso.kind }),
    });

    if (!resposta.ok) throw new Error('Falha no webhook de WhatsApp.');

    return { id: '' };
  }

  const token = process.env.WHATSAPP_TOKEN;
  const telefoneId = process.env.WHATSAPP_PHONE_ID;
  const modelo = process.env.WHATSAPP_TEMPLATE ?? 'agendamento_confirmado';

  if (!token || !telefoneId) return { skip: 'WhatsApp não configurado' };

  const resposta = await fetch(`https://graph.facebook.com/v20.0/${telefoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: aviso.destination,
      type: 'template',
      template: {
        name: modelo,
        language: { code: process.env.WHATSAPP_TEMPLATE_LANG ?? 'pt_BR' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: aviso.body.split('\n')[0].slice(0, 120) },
              { type: 'text', text: aviso.body.slice(0, 900) },
            ],
          },
        ],
      },
    }),
  });

  const corpo = await resposta.json().catch(() => null);

  if (!resposta.ok) {
    throw new Error((corpo as { error?: { message?: string } } | null)?.error?.message ?? 'Falha no WhatsApp.');
  }

  return { id: (corpo as { messages?: { id?: string }[] } | null)?.messages?.[0]?.id ?? '' };
}

async function processar(req: Request) {
  const segredo = process.env.CRON_SECRET;

  if (!segredo) {
    return Response.json({ message: 'CRON_SECRET não configurado.' }, { status: 503 });
  }

  const autorizacao = req.headers.get('authorization') ?? '';

  if (autorizacao !== `Bearer ${segredo}`) {
    return Response.json({ message: 'Não autorizado.' }, { status: 401 });
  }

  const admin = adminClient();

  if (!admin) return Response.json({ message: 'Chave de serviço ausente.' }, { status: 503 });

  const { data } = await admin
    .from('notification_outbox')
    .select('id, channel, kind, destination, subject, body, attempts')
    .eq('status', 'pending')
    .lte('scheduled_for', new Date().toISOString())
    .order('scheduled_for')
    .limit(40);

  const avisos = (data ?? []) as Aviso[];
  let enviados = 0;
  let ignorados = 0;
  let falhas = 0;

  for (const aviso of avisos) {
    try {
      const resultado = aviso.channel === 'email' ? await enviarEmail(aviso) : await enviarWhatsapp(aviso);

      if ('skip' in resultado) {
        await admin
          .from('notification_outbox')
          .update({ status: 'skipped', error: resultado.skip })
          .eq('id', aviso.id);

        ignorados += 1;
        continue;
      }

      await admin
        .from('notification_outbox')
        .update({ status: 'sent', sent_at: new Date().toISOString(), provider_id: resultado.id, attempts: aviso.attempts + 1 })
        .eq('id', aviso.id);

      enviados += 1;
    } catch (erro) {
      const tentativas = aviso.attempts + 1;

      await admin
        .from('notification_outbox')
        .update({
          attempts: tentativas,
          status: tentativas >= 3 ? 'failed' : 'pending',
          error: erro instanceof Error ? erro.message : 'Falha no envio',
          scheduled_for: new Date(Date.now() + 10 * 60_000).toISOString(),
        })
        .eq('id', aviso.id);

      falhas += 1;
    }
  }

  return Response.json({ ok: true, processados: avisos.length, enviados, ignorados, falhas });
}

export async function GET(req: Request) {
  return processar(req);
}

export async function POST(req: Request) {
  return processar(req);
}
