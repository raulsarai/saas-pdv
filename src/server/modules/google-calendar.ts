import type { SupabaseClient } from '@supabase/supabase-js';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CALENDAR_API = 'https://www.googleapis.com/calendar/v3';
const TIME_ZONE = 'America/Sao_Paulo';

export class GoogleNaoConfigurado extends Error {
  constructor() {
    super('Integração com o Google não configurada no servidor.');
  }
}

export function googleConfigurado() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function urlDeConsentimento(origem: string, state: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? '',
    redirect_uri: `${origem}/api/integracao/google/callback`,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    scope: 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email',
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function trocarCodigoPorTokens(code: string, origem: string) {
  if (!googleConfigurado()) throw new GoogleNaoConfigurado();

  const resposta = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      redirect_uri: `${origem}/api/integracao/google/callback`,
      grant_type: 'authorization_code',
    }),
  });

  const dados = (await resposta.json()) as {
    access_token?: string;
    refresh_token?: string;
    error_description?: string;
  };

  if (!resposta.ok || !dados.access_token) {
    throw new Error(dados.error_description ?? 'Google recusou a autorização.');
  }

  return {
    accessToken: dados.access_token,
    refreshToken: dados.refresh_token ?? '',
  };
}

export async function obterPerfil(accessToken: string) {
  const resposta = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!resposta.ok) return { sub: '', email: '' };

  const dados = (await resposta.json()) as { sub?: string; email?: string };
  return { sub: dados.sub ?? '', email: dados.email ?? '' };
}

export async function renovarAccessToken(refreshToken: string) {
  if (!googleConfigurado()) throw new GoogleNaoConfigurado();

  const resposta = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID ?? '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      grant_type: 'refresh_token',
    }),
  });

  const dados = (await resposta.json()) as { access_token?: string; error_description?: string };

  if (!resposta.ok || !dados.access_token) {
    throw new Error(dados.error_description ?? 'Não foi possível renovar o acesso ao Google.');
  }

  return dados.access_token;
}

type EventoInput = {
  summary: string;
  description: string;
  startsAt: string;
  endsAt: string;
  timeZone?: string;
};

function corpoDoEvento(evento: EventoInput) {
  return {
    summary: evento.summary,
    description: evento.description,
    start: { dateTime: evento.startsAt, timeZone: evento.timeZone ?? TIME_ZONE },
    end: { dateTime: evento.endsAt, timeZone: evento.timeZone ?? TIME_ZONE },
    reminders: { useDefault: true },
  };
}

export async function criarEvento(
  accessToken: string,
  calendarId: string,
  evento: EventoInput,
) {
  const resposta = await fetch(
    `${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(corpoDoEvento(evento)),
    },
  );

  const dados = (await resposta.json()) as { id?: string; error?: { message?: string } };

  if (!resposta.ok || !dados.id) {
    throw new Error(dados.error?.message ?? 'Google recusou a criação do evento.');
  }

  return dados.id;
}

export async function atualizarEvento(
  accessToken: string,
  calendarId: string,
  eventId: string,
  evento: EventoInput,
) {
  const resposta = await fetch(
    `${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(corpoDoEvento(evento)),
    },
  );

  if (!resposta.ok) {
    const dados = (await resposta.json()) as { error?: { message?: string } };
    throw new Error(dados.error?.message ?? 'Google recusou a atualização do evento.');
  }
}

export async function apagarEvento(
  accessToken: string,
  calendarId: string,
  eventId: string,
) {
  const resposta = await fetch(
    `${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (!resposta.ok && resposta.status !== 404) {
    throw new Error('Google recusou a exclusão do evento.');
  }
}

export type AgendamentoParaSync = {
  id: string;
  tenant_id: string;
  professional_id: string;
  customer_name: string;
  customer_email: string;
  starts_at: string;
  ends_at: string;
  status: string;
  google_event_id: string | null;
};

export async function sincronizarAgendamento(
  admin: SupabaseClient,
  agendamento: AgendamentoParaSync,
) {
  const { data: conexao } = await admin
    .from('calendar_connections')
    .select('id, calendar_id')
    .eq('tenant_id', agendamento.tenant_id)
    .eq('professional_id', agendamento.professional_id)
    .eq('active', true)
    .maybeSingle();

  if (!conexao) return { sincronizado: false, motivo: 'sem-conexao' };

  const { data: segredo } = await admin.rpc('get_calendar_refresh_token', {
    p_connection_id: conexao.id,
  });

  if (!segredo) return { sincronizado: false, motivo: 'sem-token' };

  const accessToken = await renovarAccessToken(segredo as string);

  if (agendamento.status === 'canceled' && agendamento.google_event_id) {
    await apagarEvento(accessToken, conexao.calendar_id, agendamento.google_event_id);

    await admin
      .from('appointments')
      .update({ google_event_id: null, google_synced_at: new Date().toISOString() })
      .eq('id', agendamento.id);

    return { sincronizado: true, acao: 'apagado' };
  }

  if (agendamento.status !== 'confirmed') {
    return { sincronizado: false, motivo: 'status' };
  }

  const evento = {
    summary: agendamento.customer_name || 'Atendimento',
    description: agendamento.customer_email
      ? `Cliente: ${agendamento.customer_name}\nE-mail: ${agendamento.customer_email}`
      : `Cliente: ${agendamento.customer_name}`,
    startsAt: agendamento.starts_at,
    endsAt: agendamento.ends_at,
  };

  if (agendamento.google_event_id) {
    await atualizarEvento(accessToken, conexao.calendar_id, agendamento.google_event_id, evento);

    await admin
      .from('appointments')
      .update({ google_synced_at: new Date().toISOString() })
      .eq('id', agendamento.id);

    return { sincronizado: true, acao: 'atualizado' };
  }

  const eventId = await criarEvento(accessToken, conexao.calendar_id, evento);

  await admin
    .from('appointments')
    .update({ google_event_id: eventId, google_synced_at: new Date().toISOString() })
    .eq('id', agendamento.id);

  return { sincronizado: true, acao: 'criado' };
}
