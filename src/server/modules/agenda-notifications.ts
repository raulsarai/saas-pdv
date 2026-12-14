import type { SupabaseClient } from '@supabase/supabase-js';

type DadosAgendamento = {
  tenant_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  starts_at: string;
  professional: string;
  servicos: string;
  loja: string;
};

const FUSO = 'America/Sao_Paulo';

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: FUSO,
    dateStyle: 'short',
    timeStyle: 'short',
  });

export function telefoneInternacional(telefone: string) {
  const digitos = telefone.replace(/\D/g, '');

  if (digitos.length === 10 || digitos.length === 11) return '55' + digitos;

  return digitos;
}

async function dadosDoAgendamento(admin: SupabaseClient, appointmentId: string) {
  const { data } = await admin
    .from('appointments')
    .select(
      'tenant_id, customer_name, customer_email, customer_phone, starts_at, professionals(name), appointment_items(services(name)), tenants(name)',
    )
    .eq('id', appointmentId)
    .maybeSingle();

  if (!data) return null;

  const linha = data as unknown as {
    tenant_id: string;
    customer_name: string;
    customer_email: string;
    customer_phone: string;
    starts_at: string;
    professionals: { name: string } | null;
    appointment_items: { services: { name: string } | null }[] | null;
    tenants: { name: string } | null;
  };

  return {
    tenant_id: linha.tenant_id,
    customer_name: linha.customer_name,
    customer_email: linha.customer_email ?? '',
    customer_phone: linha.customer_phone ?? '',
    starts_at: linha.starts_at,
    professional: linha.professionals?.name ?? '',
    servicos: (linha.appointment_items ?? [])
      .map((item) => item.services?.name ?? '')
      .filter(Boolean)
      .join(', '),
    loja: linha.tenants?.name ?? 'Estabelecimento',
  } satisfies DadosAgendamento;
}

function texto(kind: 'confirmation' | 'reminder' | 'canceled' | 'rescheduled', dados: DadosAgendamento) {
  const quando = dataHora(dados.starts_at);

  if (kind === 'canceled') {
    return `Olá, ${dados.customer_name}. Seu agendamento em ${dados.loja} foi cancelado.\n\nServiço: ${dados.servicos}\nProfissional: ${dados.professional}\nHorário: ${quando}`;
  }

  if (kind === 'rescheduled') {
    return `Olá, ${dados.customer_name}. Seu agendamento em ${dados.loja} foi remarcado.\n\nServiço: ${dados.servicos}\nProfissional: ${dados.professional}\nNovo horário: ${quando}`;
  }

  if (kind === 'reminder') {
    return `Lembrete: ${dados.customer_name}, seu atendimento em ${dados.loja} está chegando.\n\nServiço: ${dados.servicos}\nProfissional: ${dados.professional}\nHorário: ${quando}`;
  }

  return `Olá, ${dados.customer_name}. Seu agendamento em ${dados.loja} está confirmado.\n\nServiço: ${dados.servicos}\nProfissional: ${dados.professional}\nHorário: ${quando}\n\nSe precisar remarcar ou cancelar, use o link enviado na confirmação.`;
}

export async function enfileirarAvisos(
  admin: SupabaseClient,
  appointmentId: string,
  kind: 'confirmation' | 'reminder' | 'canceled' | 'rescheduled',
) {
  const dados = await dadosDoAgendamento(admin, appointmentId);

  if (!dados) return;

  const { data: config } = await admin
    .from('agenda_settings')
    .select('reminder_whatsapp, reminder_email, reminder_hours')
    .eq('tenant_id', dados.tenant_id)
    .maybeSingle();

  const cfg = (config ?? {}) as {
    reminder_whatsapp?: boolean;
    reminder_email?: boolean;
    reminder_hours?: number[];
  };

  const querEmail = cfg.reminder_email !== false && dados.customer_email.trim() !== '';
  const telefone = telefoneInternacional(dados.customer_phone);
  const querWhatsapp = cfg.reminder_whatsapp !== false && telefone.length >= 12;
  const corpo = texto(kind, dados);

  const linhas: Record<string, unknown>[] = [];

  if (querEmail) {
    linhas.push({
      tenant_id: dados.tenant_id,
      appointment_id: appointmentId,
      channel: 'email',
      kind,
      destination: dados.customer_email.trim(),
      subject: kind === 'canceled' ? 'Agendamento cancelado' : kind === 'reminder' ? 'Lembrete do seu atendimento' : 'Seu agendamento',
      body: corpo,
      scheduled_for: new Date().toISOString(),
    });
  }

  if (querWhatsapp) {
    linhas.push({
      tenant_id: dados.tenant_id,
      appointment_id: appointmentId,
      channel: 'whatsapp',
      kind,
      destination: telefone,
      subject: '',
      body: corpo,
      scheduled_for: new Date().toISOString(),
    });
  }

  if (kind === 'confirmation') {
    const horas = [...new Set(cfg.reminder_hours ?? [24, 2])];

    for (const antecedencia of horas) {
      const quando = new Date(new Date(dados.starts_at).getTime() - antecedencia * 3_600_000);

      if (quando.getTime() <= Date.now()) continue;

      if (querEmail) {
        linhas.push({
          tenant_id: dados.tenant_id,
          appointment_id: appointmentId,
          channel: 'email',
          kind: 'reminder',
          destination: dados.customer_email.trim(),
          subject: 'Lembrete do seu atendimento',
          body: texto('reminder', dados),
          scheduled_for: quando.toISOString(),
        });
      }

      if (querWhatsapp) {
        linhas.push({
          tenant_id: dados.tenant_id,
          appointment_id: appointmentId,
          channel: 'whatsapp',
          kind: 'reminder',
          destination: telefone,
          subject: '',
          body: texto('reminder', dados),
          scheduled_for: quando.toISOString(),
        });
      }
    }
  }

  if (linhas.length === 0) return;

  await admin.from('notification_outbox').upsert(linhas, {
    onConflict: 'appointment_id,channel,kind,scheduled_for',
    ignoreDuplicates: true,
  });
}
