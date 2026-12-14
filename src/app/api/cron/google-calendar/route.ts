import { NextResponse } from 'next/server';
import { adminClient } from '@/server/supabase-admin';
import { sincronizarAgendamento, googleConfigurado } from '@/server/modules/google-calendar';

export async function GET(request: Request) {
  const segredo = request.headers.get('x-cron-secret');

  if (!process.env.CRON_SECRET || segredo !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  if (!googleConfigurado()) {
    return NextResponse.json({ ok: true, ignorado: 'google-nao-configurado' });
  }

  const admin = adminClient();

  if (!admin) {
    return NextResponse.json({ error: 'Servidor sem chave de serviço.' }, { status: 500 });
  }

  const { data: pendentes } = await admin
    .from('appointments')
    .select('id, tenant_id, professional_id, customer_name, customer_email, starts_at, ends_at, status, google_event_id')
    .in('status', ['confirmed', 'canceled'])
    .or('google_synced_at.is.null,updated_at.gt.google_synced_at')
    .order('updated_at')
    .limit(50);

  const resultado = { total: pendentes?.length ?? 0, criados: 0, atualizados: 0, apagados: 0, erros: 0 };

  for (const agendamento of pendentes ?? []) {
    try {
      const r = await sincronizarAgendamento(admin, agendamento);

      if (r.acao === 'criado') resultado.criados += 1;
      if (r.acao === 'atualizado') resultado.atualizados += 1;
      if (r.acao === 'apagado') resultado.apagados += 1;
    } catch (falha) {
      resultado.erros += 1;

      if (agendamento.professional_id) {
        await admin
          .from('calendar_connections')
          .update({ last_error: falha instanceof Error ? falha.message : 'Erro desconhecido' })
          .eq('tenant_id', agendamento.tenant_id)
          .eq('professional_id', agendamento.professional_id);
      }
    }
  }

  return NextResponse.json(resultado);
}
