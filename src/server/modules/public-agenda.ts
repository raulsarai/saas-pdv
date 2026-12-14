import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { enfileirarAvisos } from './agenda-notifications';
import { adminClient } from '@/server/supabase-admin';

const FUSO = 'America/Sao_Paulo';
const OFFSET = '-03:00';
const MINUTO = 60_000;

const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const reservaSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(10).max(30),
  customerEmail: z.string().trim().email().max(160).optional().or(z.literal('')),
  serviceIds: z.array(z.string().uuid()).min(1).max(6),
  professionalId: z.string().uuid(),
  date: dataIso,
  time: hora,
  notes: z.string().trim().max(500).default(''),
  consent: z.literal(true),
  website: z.string().max(0).optional(),
});

export const remarcarSchema = z.object({
  date: dataIso,
  time: hora,
});

const diaLocal = (instante: Date | string) =>
  new Date(instante).toLocaleDateString('en-CA', { timeZone: FUSO });

const horaLocal = (instante: Date | string) =>
  new Date(instante).toLocaleTimeString('pt-BR', {
    timeZone: FUSO,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

const minutosDoDia = (texto: string) => Number(texto.slice(0, 2)) * 60 + Number(texto.slice(3, 5));
const minutosLocais = (instante: Date | string) => minutosDoDia(horaLocal(instante));
const paraIso = (data: string, horario: string) => new Date(`${data}T${horario}:00${OFFSET}`);

function cliente() {
  const admin = adminClient();

  if (!admin) throw new Error('Servidor sem chave de serviço configurada.');

  return admin;
}

async function lojaPorSlug(admin: SupabaseClient, slug: string) {
  const { data } = await admin
    .from('agenda_settings')
    .select(
      'tenant_id, segment, terms, address, phone, welcome_text, public_enabled, public_slug, auto_confirm, deposit_method, min_notice_hours, max_days_ahead, cancel_window_hours, slot_step_min, tenant:tenants(name, logo_url)',
    )
    .eq('public_slug', slug)
    .eq('public_enabled', true)
    .maybeSingle();

  if (!data) return null;

  const linha = data as unknown as {
    tenant_id: string;
    terms: Record<string, string> | null;
    address: string;
    phone: string;
    welcome_text: string;
    auto_confirm: boolean;
    deposit_method: 'none' | 'pix' | 'card';
    min_notice_hours: number;
    max_days_ahead: number;
    cancel_window_hours: number;
    slot_step_min: number;
    tenant: { name: string; logo_url: string | null } | null;
  };

  return {
    tenantId: linha.tenant_id,
    nome: linha.tenant?.name ?? 'Estabelecimento',
    logo: linha.tenant?.logo_url ?? '',
    endereco: linha.address,
    telefone: linha.phone,
    boasVindas: linha.welcome_text,
    autoConfirmar: linha.auto_confirm,
    sinal: linha.deposit_method,
    antecedencia: linha.min_notice_hours,
    janela: linha.max_days_ahead,
    cancelamento: linha.cancel_window_hours,
    passo: linha.slot_step_min,
  };
}

export async function dadosPublicos(slug: string) {
  const admin = cliente();
  const loja = await lojaPorSlug(admin, slug);

  if (!loja) return null;

  const [servicos, profissionais, categorias] = await Promise.all([
    admin
      .from('services')
      .select('id, category_id, name, description, duration_min, price, modality')
      .eq('tenant_id', loja.tenantId)
      .eq('active', true)
      .eq('online_bookable', true)
      .order('name'),
    admin
      .from('professionals')
      .select('id, name, role_title, bio, photo_url, color, professional_services(service_id, price_override)')
      .eq('tenant_id', loja.tenantId)
      .eq('active', true)
      .eq('accepts_online', true)
      .order('name'),
    admin
      .from('service_categories')
      .select('id, name')
      .eq('tenant_id', loja.tenantId)
      .order('sort_order'),
  ]);

  return {
    loja,
    categorias: (categorias.data ?? []) as { id: string; name: string }[],
    servicos: (servicos.data ?? []).map((item) => ({
      id: item.id,
      categoryId: item.category_id,
      nome: item.name,
      descricao: item.description,
      duracao: item.duration_min,
      preco: Number(item.price),
      modalidade: item.modality,
    })),
    profissionais: (profissionais.data ?? []).map((item) => {
      const linhas = (item.professional_services ?? []) as { service_id: string; price_override: number | null }[];

      return {
        id: item.id,
        nome: item.name,
        cargo: item.role_title,
        bio: item.bio,
        foto: item.photo_url,
        cor: item.color,
        servicos: linhas.map((linha) => ({
          serviceId: linha.service_id,
          preco: linha.price_override === null ? null : Number(linha.price_override),
        })),
      };
    }),
  };
}

type ServicoPublico = { id: string; name: string; duration_min: number; price: number; buffer_before_min: number; buffer_after_min: number };

async function montarItens(
  admin: SupabaseClient,
  tenantId: string,
  professionalId: string,
  serviceIds: string[],
  inicio: Date,
) {
  const { data } = await admin
    .from('services')
    .select('id, name, duration_min, buffer_before_min, buffer_after_min, price')
    .eq('tenant_id', tenantId)
    .in('id', serviceIds);

  const servicos = (data ?? []) as ServicoPublico[];

  if (servicos.length !== serviceIds.length) throw new Error('Serviço indisponível.');

  const { data: vinculos } = await admin
    .from('professional_services')
    .select('service_id, price_override, duration_override')
    .eq('tenant_id', tenantId)
    .eq('professional_id', professionalId)
    .in('service_id', serviceIds);

  const mapa = new Map(
    ((vinculos ?? []) as { service_id: string; price_override: number | null; duration_override: number | null }[]).map(
      (item) => [item.service_id, item],
    ),
  );

  if (serviceIds.some((id) => !mapa.has(id))) throw new Error('Este profissional não realiza um dos serviços.');

  let cursor = inicio.getTime();
  const itens: { serviceId: string; startsAt: Date; endsAt: Date; duration: number; price: number }[] = [];

  for (const serviceId of serviceIds) {
    const servico = servicos.find((item) => item.id === serviceId)!;
    const ajuste = mapa.get(serviceId)!;
    const duracao = ajuste.duration_override ?? servico.duration_min;
    const preco = ajuste.price_override === null ? Number(servico.price) : Number(ajuste.price_override);

    cursor += servico.buffer_before_min * MINUTO;

    const comeco = cursor;
    cursor += duracao * MINUTO;

    itens.push({ serviceId, startsAt: new Date(comeco), endsAt: new Date(cursor), duration: duracao, price: preco });
    cursor += servico.buffer_after_min * MINUTO;
  }

  return { itens, fim: new Date(cursor) };
}

async function faixasDoDia(admin: SupabaseClient, tenantId: string, professionalId: string, data: string) {
  const { data: faixas } = await admin
    .from('professional_hours')
    .select('weekday, start_time, end_time')
    .eq('tenant_id', tenantId)
    .eq('professional_id', professionalId);

  const weekday = new Date(`${data}T12:00:00${OFFSET}`).getDay();

  return ((faixas ?? []) as { weekday: number; start_time: string; end_time: string }[]).filter(
    (faixa) => faixa.weekday === weekday,
  );
}

async function ocupacoes(admin: SupabaseClient, tenantId: string, professionalId: string, inicio: Date, fim: Date) {
  const { data } = await admin
    .from('appointments')
    .select('id, starts_at, ends_at')
    .eq('tenant_id', tenantId)
    .eq('professional_id', professionalId)
    .in('status', ['pending', 'confirmed', 'checked_in', 'in_service'])
    .lt('starts_at', fim.toISOString())
    .gt('ends_at', inicio.toISOString());

  return (data ?? []) as { id: string; starts_at: string; ends_at: string }[];
}

async function bloqueios(admin: SupabaseClient, tenantId: string, professionalId: string, inicio: Date, fim: Date) {
  const { data } = await admin
    .from('time_blocks')
    .select('id, starts_at, ends_at')
    .eq('tenant_id', tenantId)
    .or(`professional_id.eq.${professionalId},professional_id.is.null`)
    .lt('starts_at', fim.toISOString())
    .gt('ends_at', inicio.toISOString());

  return (data ?? []) as { id: string; starts_at: string; ends_at: string }[];
}

export async function horariosPublicos(slug: string, input: { date: string; professionalId: string; serviceIds: string[] }) {
  const admin = cliente();
  const loja = await lojaPorSlug(admin, slug);

  if (!loja) return { horarios: [] };

  const faixas = await faixasDoDia(admin, loja.tenantId, input.professionalId, input.date);

  if (faixas.length === 0) return { horarios: [] };

  const hoje = diaLocal(new Date());
  const limite = new Date(Date.now() + loja.janela * 86_400_000);

  if (input.date < hoje || new Date(`${input.date}T23:59:59${OFFSET}`) > limite) return { horarios: [] };

  const { itens } = await montarItens(admin, loja.tenantId, input.professionalId, input.serviceIds, paraIso(input.date, '00:00'));
  const duracaoTotal = itens.reduce((soma, item) => soma + (item.endsAt.getTime() - item.startsAt.getTime()), 0);

  const base = new Date(`${input.date}T00:00:00${OFFSET}`);
  const ocupados = await ocupacoes(admin, loja.tenantId, input.professionalId, base, new Date(base.getTime() + 86_400_000));
  const travados = await bloqueios(admin, loja.tenantId, input.professionalId, base, new Date(base.getTime() + 86_400_000));
  const minimo = Date.now() + loja.antecedencia * 3_600_000;
  const horarios: string[] = [];

  for (const faixa of faixas) {
    const inicioFaixa = minutosDoDia(faixa.start_time);
    const fimFaixa = minutosDoDia(faixa.end_time);

    for (let minuto = inicioFaixa; minuto + loja.passo <= fimFaixa; minuto += loja.passo) {
      const texto = `${String(Math.floor(minuto / 60)).padStart(2, '0')}:${String(minuto % 60).padStart(2, '0')}`;
      const inicio = paraIso(input.date, texto);

      if (inicio.getTime() < minimo) continue;

      const fim = new Date(inicio.getTime() + duracaoTotal);

      if (diaLocal(fim) !== input.date || minutosLocais(fim) > fimFaixa) continue;

      const colide =
        ocupados.some((item) => inicio < new Date(item.ends_at) && fim > new Date(item.starts_at)) ||
        travados.some((item) => inicio < new Date(item.ends_at) && fim > new Date(item.starts_at));

      if (!colide) horarios.push(texto);
    }
  }

  return { horarios: [...new Set(horarios)].sort() };
}

export async function reservarPublico(slug: string, input: z.infer<typeof reservaSchema>) {
  const admin = cliente();
  const loja = await lojaPorSlug(admin, slug);

  if (!loja) throw new Error('Página de agendamento indisponível.');

  const inicio = paraIso(input.date, input.time);
  const faixas = await faixasDoDia(admin, loja.tenantId, input.professionalId, input.date);

  if (faixas.length === 0) throw new Error('O profissional não atende neste dia.');

  const { itens, fim } = await montarItens(admin, loja.tenantId, input.professionalId, input.serviceIds, inicio);

  const minutoInicio = minutosLocais(inicio);
  const minutoFim = minutosLocais(fim);
  const diaTermina = diaLocal(fim) !== input.date;

  if (
    !faixas.some(
      (faixa) => minutoInicio >= minutosDoDia(faixa.start_time) && minutoFim <= minutosDoDia(faixa.end_time) && !diaTermina,
    )
  ) {
    throw new Error('Horário fora do expediente.');
  }

  if (inicio.getTime() < Date.now() + loja.antecedencia * 3_600_000) {
    throw new Error('Escolha um horário com mais antecedência.');
  }

  if ((await ocupacoes(admin, loja.tenantId, input.professionalId, inicio, fim)).length > 0) {
    throw new Error('Este horário acabou de ser ocupado. Escolha outro.');
  }

  if ((await bloqueios(admin, loja.tenantId, input.professionalId, inicio, fim)).length > 0) {
    throw new Error('Este horário não está disponível.');
  }

  const total = itens.reduce((soma, item) => soma + item.price, 0);

  const { data, error } = await admin
    .from('appointments')
    .insert({
      tenant_id: loja.tenantId,
      customer_name: input.customerName,
      customer_phone: input.customerPhone,
      customer_email: input.customerEmail ?? '',
      professional_id: input.professionalId,
      starts_at: inicio.toISOString(),
      ends_at: fim.toISOString(),
      status: loja.autoConfirmar ? 'confirmed' : 'pending',
      origin: 'public',
      notes: input.notes,
      total,
      consent_at: new Date().toISOString(),
    })
    .select('id, public_token, status')
    .single();

  if (error || !data) {
    if (error?.code === '23P01') throw new Error('Este horário acabou de ser ocupado. Escolha outro.');

    throw new Error('Não foi possível concluir o agendamento.');
  }

  const criado = data as { id: string; public_token: string; status: string };

  const insercao = await admin.from('appointment_items').insert(
    itens.map((item, indice) => ({
      tenant_id: loja.tenantId,
      appointment_id: criado.id,
      service_id: item.serviceId,
      professional_id: input.professionalId,
      starts_at: item.startsAt.toISOString(),
      ends_at: item.endsAt.toISOString(),
      duration_min: item.duration,
      price: item.price,
      line_no: indice + 1,
    })),
  );

  if (insercao.error) {
    await admin.from('appointments').delete().eq('id', criado.id);
    throw new Error('Não foi possível salvar os serviços do agendamento.');
  }

  await admin.from('appointment_status_log').insert({
    tenant_id: loja.tenantId,
    appointment_id: criado.id,
    from_status: null,
    to_status: criado.status,
    reason: 'Agendamento feito pela página pública',
  });

  await enfileirarAvisos(admin, criado.id, 'confirmation');

  return {
    token: criado.public_token,
    status: criado.status,
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
    total,
  };
}

export async function gerenciarPorToken(token: string) {
  const admin = cliente();

  const { data } = await admin
    .from('appointments')
    .select(
      'id, tenant_id, customer_name, starts_at, ends_at, status, total, canceled_reason, professional_id, professionals(name), appointment_items(service_id, services(name)), tenants(name)',
    )
    .eq('public_token', token)
    .maybeSingle();

  if (!data) return null;

  const linha = data as unknown as {
    id: string;
    tenant_id: string;
    customer_name: string;
    starts_at: string;
    ends_at: string;
    status: string;
    total: number;
    canceled_reason: string | null;
    professional_id: string;
    professionals: { name: string } | null;
    appointment_items: { service_id: string; services: { name: string } | null }[] | null;
    tenants: { name: string } | null;
  };

  const { data: config } = await admin
    .from('agenda_settings')
    .select('cancel_window_hours, public_slug')
    .eq('tenant_id', linha.tenant_id)
    .maybeSingle();

  return {
    id: linha.id,
    tenantId: linha.tenant_id,
    cliente: linha.customer_name,
    loja: linha.tenants?.name ?? '',
    profissional: linha.professionals?.name ?? '',
    professionalId: linha.professional_id,
    servicos: (linha.appointment_items ?? []).map((item) => item.services?.name ?? '').filter(Boolean),
    serviceIds: (linha.appointment_items ?? []).map((item) => item.service_id).filter(Boolean),
    slug: (config as { public_slug?: string | null } | null)?.public_slug ?? '',
    inicio: linha.starts_at,
    fim: linha.ends_at,
    status: linha.status,
    total: Number(linha.total),
    motivo: linha.canceled_reason,
    janelaCancelamento: (config as { cancel_window_hours?: number } | null)?.cancel_window_hours ?? 12,
  };
}

async function tokenValido(token: string) {
  const admin = cliente();
  const { data } = await admin
    .from('appointments')
    .select('id, tenant_id, status, starts_at, ends_at, professional_id, customer_name, customer_phone')
    .eq('public_token', token)
    .maybeSingle();

  if (!data) throw new Error('Agendamento não encontrado.');

  const linha = data as {
    id: string;
    tenant_id: string;
    status: string;
    starts_at: string;
    ends_at: string;
    professional_id: string;
    customer_name: string;
    customer_phone: string;
  };

  const { data: config } = await admin
    .from('agenda_settings')
    .select('cancel_window_hours')
    .eq('tenant_id', linha.tenant_id)
    .maybeSingle();

  return { admin, linha, janela: (config as { cancel_window_hours?: number } | null)?.cancel_window_hours ?? 12 };
}

export async function cancelarPublico(token: string) {
  const { admin, linha, janela } = await tokenValido(token);

  if (['canceled', 'completed', 'no_show'].includes(linha.status)) {
    throw new Error('Este agendamento não pode mais ser cancelado.');
  }

  if (new Date(linha.starts_at).getTime() - Date.now() < janela * 3_600_000) {
    throw new Error(`O cancelamento online é permitido até ${janela} horas antes do atendimento.`);
  }

  const { error } = await admin
    .from('appointments')
    .update({ status: 'canceled', canceled_at: new Date().toISOString(), canceled_reason: 'Cancelado pelo cliente', updated_at: new Date().toISOString() })
    .eq('id', linha.id);

  if (error) throw new Error('Não foi possível cancelar.');

  await admin.from('appointment_status_log').insert({
    tenant_id: linha.tenant_id,
    appointment_id: linha.id,
    from_status: linha.status,
    to_status: 'canceled',
    reason: 'Cancelado pelo cliente pela página pública',
  });

  await enfileirarAvisos(admin, linha.id, 'canceled');
}

export async function remarcarPublico(token: string, input: z.infer<typeof remarcarSchema>) {
  const { admin, linha, janela } = await tokenValido(token);

  if (['canceled', 'completed', 'no_show'].includes(linha.status)) {
    throw new Error('Este agendamento não pode mais ser remarcado.');
  }

  if (new Date(linha.starts_at).getTime() - Date.now() < janela * 3_600_000) {
    throw new Error(`A remarcação online é permitida até ${janela} horas antes do atendimento.`);
  }

  const { data: itens } = await admin
    .from('appointment_items')
    .select('service_id')
    .eq('appointment_id', linha.id)
    .order('line_no');

  const serviceIds = ((itens ?? []) as { service_id: string }[]).map((item) => item.service_id);
  const inicio = paraIso(input.date, input.time);
  const faixas = await faixasDoDia(admin, linha.tenant_id, linha.professional_id, input.date);

  if (faixas.length === 0) throw new Error('O profissional não atende neste dia.');

  const { itens: novos, fim } = await montarItens(admin, linha.tenant_id, linha.professional_id, serviceIds, inicio);

  const minutoInicio = minutosLocais(inicio);
  const minutoFim = minutosLocais(fim);
  const diaTermina = diaLocal(fim) !== input.date;

  if (
    !faixas.some(
      (faixa) => minutoInicio >= minutosDoDia(faixa.start_time) && minutoFim <= minutosDoDia(faixa.end_time) && !diaTermina,
    )
  ) {
    throw new Error('Horário fora do expediente.');
  }

  if (inicio.getTime() < Date.now() + 60 * MINUTO) throw new Error('Escolha um horário com mais antecedência.');

  const choque = await ocupacoes(admin, linha.tenant_id, linha.professional_id, inicio, fim);

  if (choque.some((item) => item.id !== linha.id)) {
    throw new Error('Este horário acabou de ser ocupado. Escolha outro.');
  }

  if ((await bloqueios(admin, linha.tenant_id, linha.professional_id, inicio, fim)).length > 0) {
    throw new Error('Este horário não está disponível.');
  }

  const total = novos.reduce((soma, item) => soma + item.price, 0);

  const { error } = await admin
    .from('appointments')
    .update({ starts_at: inicio.toISOString(), ends_at: fim.toISOString(), total, updated_at: new Date().toISOString() })
    .eq('id', linha.id);

  if (error) throw new Error('Não foi possível remarcar.');

  await admin.from('appointment_items').delete().eq('appointment_id', linha.id);

  await admin.from('appointment_items').insert(
    novos.map((item, indice) => ({
      tenant_id: linha.tenant_id,
      appointment_id: linha.id,
      service_id: item.serviceId,
      professional_id: linha.professional_id,
      starts_at: item.startsAt.toISOString(),
      ends_at: item.endsAt.toISOString(),
      duration_min: item.duration,
      price: item.price,
      line_no: indice + 1,
    })),
  );

  await admin.from('appointment_status_log').insert({
    tenant_id: linha.tenant_id,
    appointment_id: linha.id,
    from_status: linha.status,
    to_status: linha.status,
    reason: 'Remarcado pelo cliente pela página pública',
  });

  await enfileirarAvisos(admin, linha.id, 'rescheduled');

  return { inicio: inicio.toISOString() };
}
