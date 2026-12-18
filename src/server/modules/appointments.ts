import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

const STATUS = ['pending', 'confirmed', 'checked_in', 'in_service', 'completed', 'canceled', 'no_show'] as const;
type Status = (typeof STATUS)[number];

const TRANSICOES: Record<Status, Status[]> = {
  pending: ['confirmed', 'canceled', 'no_show'],
  confirmed: ['checked_in', 'in_service', 'canceled', 'no_show', 'completed'],
  checked_in: ['in_service', 'canceled', 'no_show'],
  in_service: ['completed', 'canceled'],
  completed: [],
  canceled: [],
  no_show: [],
};

const STATUS_ENUM = [...STATUS] as [Status, ...Status[]];

const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const telefone = z.string().trim().max(30);

export const appointmentSchema = z.object({
  id: z.string().uuid().optional(),
  customerId: z.string().uuid().nullable().optional(),
  customerName: z.string().trim().min(2).max(120),
  customerPhone: telefone.default(''),
  professionalId: z.string().uuid(),
  serviceIds: z.array(z.string().uuid()).min(1).max(10),
  date: dataIso,
  time: hora,
  notes: z.string().trim().max(600).default(''),
  status: z.enum(STATUS_ENUM).default('confirmed'),
});

export const statusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(STATUS_ENUM),
  reason: z.string().trim().max(300).default(''),
});

export const rescheduleSchema = z.object({
  id: z.string().uuid(),
  date: dataIso,
  time: hora,
  professionalId: z.string().uuid(),
});

export const waitlistSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerPhone: telefone.default(''),
  serviceId: z.string().uuid().nullable().optional(),
  professionalId: z.string().uuid().nullable().optional(),
  desiredFrom: dataIso,
  desiredTo: dataIso,
  notes: z.string().trim().max(300).default(''),
});

const FUSO = 'America/Sao_Paulo';
const OFFSET = '-03:00';
const MINUTO = 60_000;

const paraIso = (data: string, horario: string) => new Date(`${data}T${horario}:00${OFFSET}`);

const minutosDoDia = (horario: string) => Number(horario.slice(0, 2)) * 60 + Number(horario.slice(3, 5));

function diaLocal(instante: Date | string) {
  return new Date(instante).toLocaleDateString('en-CA', { timeZone: FUSO });
}

function horaLocal(instante: Date | string) {
  return new Date(instante).toLocaleTimeString('pt-BR', {
    timeZone: FUSO,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function minutosLocais(instante: Date | string) {
  return minutosDoDia(horaLocal(instante));
}

function falha(onde: string, mensagem: string, error: { message: string; code?: string }) {
  console.error(JSON.stringify({ level: 'ERROR', where: onde, message: error.message, code: error.code }));

  return new ApiError(500, 'APPOINTMENT_FAILED', mensagem);
}

function exigirProfissionalPermitido(ctx: AuthContext, professionalId: string) {
  if (ctx.restrictedProfessionalId && ctx.restrictedProfessionalId !== professionalId) {
    throw new ApiError(403, 'FORBIDDEN_PROFESSIONAL', 'Você só pode gerenciar a sua própria agenda.');
  }
}

type ProfissionalBase = { id: string; name: string; color: string; accepts_online: boolean; active: boolean };

async function profissionalDa(ctx: AuthContext, id: string) {
  const { data, error } = await ctx.supabase
    .from('professionals')
    .select('id, name, color, accepts_online, active')
    .eq('tenant_id', ctx.tenantId)
    .eq('id', id)
    .maybeSingle();

  if (error) throw falha('profissionalDa', 'Não foi possível ler o profissional.', error);
  if (!data) throw new ApiError(422, 'PROFESSIONAL_NOT_FOUND', 'Profissional não encontrado.');

  return data as unknown as ProfissionalBase;
}

type ServicoBase = {
  id: string;
  name: string;
  duration_min: number;
  buffer_before_min: number;
  buffer_after_min: number;
  price: number;
  active: boolean;
};

async function servicosDa(ctx: AuthContext, ids: string[]) {
  const { data, error } = await ctx.supabase
    .from('services')
    .select('id, name, duration_min, buffer_before_min, buffer_after_min, price, active')
    .eq('tenant_id', ctx.tenantId)
    .in('id', ids);

  if (error) throw falha('servicosDa', 'Não foi possível ler os serviços.', error);

  const encontrados = (data ?? []) as unknown as ServicoBase[];

  if (encontrados.length !== ids.length) {
    throw new ApiError(422, 'SERVICE_NOT_FOUND', 'Um dos serviços escolhidos não existe mais.');
  }

  const inativos = encontrados.filter((item) => !item.active);

  if (inativos.length > 0) {
    throw new ApiError(422, 'SERVICE_INACTIVE', `Serviço arquivado: ${inativos[0].name}.`);
  }

  return ids.map((id) => encontrados.find((item) => item.id === id)!);
}

async function atendeAo(ctx: AuthContext, professionalId: string, serviceIds: string[]) {
  const { data, error } = await ctx.supabase
    .from('professional_services')
    .select('service_id, price_override, duration_override')
    .eq('tenant_id', ctx.tenantId)
    .eq('professional_id', professionalId)
    .in('service_id', serviceIds);

  if (error) throw falha('atendeAo', 'Não foi possível conferir os serviços do profissional.', error);

  const mapa = new Map(
    ((data ?? []) as { service_id: string; price_override: number | null; duration_override: number | null }[]).map(
      (item) => [item.service_id, item],
    ),
  );

  const faltando = serviceIds.filter((id) => !mapa.has(id));

  if (faltando.length > 0) {
    throw new ApiError(422, 'PROFESSIONAL_DOES_NOT_SERVE', 'Este profissional não realiza um dos serviços escolhidos.');
  }

  return mapa;
}

function montarItens(
  servicos: ServicoBase[],
  mapa: Map<string, { price_override: number | null; duration_override: number | null }>,
  inicio: Date,
) {
  let cursor = inicio.getTime();
  const itens: { serviceId: string; startsAt: Date; endsAt: Date; duration: number; price: number }[] = [];

  for (const servico of servicos) {
    const ajuste = mapa.get(servico.id)!;
    const duracao = ajuste.duration_override ?? servico.duration_min;
    const preco = ajuste.price_override === null ? Number(servico.price) : Number(ajuste.price_override);

    cursor += servico.buffer_before_min * MINUTO;

    const comeco = cursor;

    cursor += duracao * MINUTO;

    itens.push({
      serviceId: servico.id,
      startsAt: new Date(comeco),
      endsAt: new Date(cursor),
      duration: duracao,
      price: preco,
    });

    cursor += servico.buffer_after_min * MINUTO;
  }

  return { itens, fim: new Date(cursor) };
}

type Faixa = { weekday: number; start_time: string; end_time: string };

async function gradeDoDia(ctx: AuthContext, professionalId: string, data: string) {
  const { data: faixas, error } = await ctx.supabase
    .from('professional_hours')
    .select('weekday, start_time, end_time')
    .eq('tenant_id', ctx.tenantId)
    .eq('professional_id', professionalId);

  if (error) throw falha('gradeDoDia', 'Não foi possível ler os horários do profissional.', error);

  const weekday = new Date(`${data}T12:00:00${OFFSET}`).getDay();

  return ((faixas ?? []) as unknown as Faixa[]).filter((faixa) => faixa.weekday === weekday);
}

async function conflitos(
  ctx: AuthContext,
  professionalId: string,
  inicio: Date,
  fim: Date,
  ignorarId?: string,
) {
  const { data, error } = await ctx.supabase
    .from('appointments')
    .select('id, starts_at, ends_at, customer_name, status')
    .eq('tenant_id', ctx.tenantId)
    .eq('professional_id', professionalId)
    .in('status', ['pending', 'confirmed', 'checked_in', 'in_service'])
    .lt('starts_at', fim.toISOString())
    .gt('ends_at', inicio.toISOString());

  if (error) throw falha('conflitos', 'Não foi possível conferir a agenda.', error);

  return ((data ?? []) as { id: string; starts_at: string; ends_at: string; customer_name: string }[]).filter(
    (item) => item.id !== ignorarId,
  );
}

async function bloqueiosNoPeriodo(ctx: AuthContext, professionalId: string, inicio: Date, fim: Date) {
  const { data, error } = await ctx.supabase
    .from('time_blocks')
    .select('id, starts_at, ends_at, reason')
    .eq('tenant_id', ctx.tenantId)
    .or(`professional_id.eq.${professionalId},professional_id.is.null`)
    .lt('starts_at', fim.toISOString())
    .gt('ends_at', inicio.toISOString());

  if (error) throw falha('bloqueiosNoPeriodo', 'Não foi possível conferir os bloqueios.', error);

  return (data ?? []) as { id: string; starts_at: string; ends_at: string; reason: string }[];
}

type LinhaAppointment = {
  id: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string;
  professional_id: string;
  starts_at: string;
  ends_at: string;
  status: Status;
  origin: string;
  notes: string;
  total: number;
  deposit_amount: number;
  deposit_method: string;
  canceled_reason: string | null;
  completed_at: string | null;
  created_at: string;
  professionals: { name: string; color: string } | null;
  appointment_items:
    | { id: string; service_id: string; duration_min: number; price: number; line_no: number; services: { name: string } | null }[]
    | null;
};

export async function listAppointments(
  ctx: AuthContext,
  input: { from: string; to: string; professionalId?: string | null; status?: string | null },
) {
  const inicio = new Date(`${input.from}T00:00:00${OFFSET}`);
  const fim = new Date(`${input.to}T23:59:59${OFFSET}`);

  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime()) || inicio > fim) {
    throw new ApiError(400, 'INVALID_RANGE', 'Período inválido.');
  }

  if ((fim.getTime() - inicio.getTime()) / 86_400_000 > 62) {
    throw new ApiError(422, 'RANGE_TOO_LONG', 'Escolha um período de até 62 dias.');
  }

  const filtroProfissional = ctx.restrictedProfessionalId ?? input.professionalId ?? null;

  let consulta = ctx.supabase
    .from('appointments')
    .select(
      'id, customer_id, customer_name, customer_phone, professional_id, starts_at, ends_at, status, origin, notes, total, deposit_amount, deposit_method, canceled_reason, completed_at, created_at, professionals(name, color), appointment_items(id, service_id, duration_min, price, line_no, services(name))',
    )
    .eq('tenant_id', ctx.tenantId)
    .gte('starts_at', inicio.toISOString())
    .lte('starts_at', fim.toISOString())
    .order('starts_at')
    .limit(3000);

  if (filtroProfissional) consulta = consulta.eq('professional_id', filtroProfissional);
  if (input.status) consulta = consulta.eq('status', input.status);

  const { data, error } = await consulta;

  if (error) throw falha('listAppointments', 'Não foi possível ler a agenda.', error);

  const agendamentos = ((data ?? []) as unknown as LinhaAppointment[]).map((item) => ({
    id: item.id,
    customerId: item.customer_id,
    cliente: item.customer_name,
    telefone: item.customer_phone,
    professionalId: item.professional_id,
    profissional: item.professionals?.name ?? '',
    cor: item.professionals?.color ?? '#9333ea',
    inicio: item.starts_at,
    fim: item.ends_at,
    status: item.status,
    origem: item.origin,
    observacoes: item.notes,
    total: Number(item.total),
    sinal: Number(item.deposit_amount),
    sinalForma: item.deposit_method,
    motivoCancelamento: item.canceled_reason,
    concluidoEm: item.completed_at,
    criadoEm: item.created_at,
    servicos: [...(item.appointment_items ?? [])]
      .sort((a, b) => a.line_no - b.line_no)
      .map((linha) => ({
        id: linha.id,
        serviceId: linha.service_id,
        nome: linha.services?.name ?? 'Serviço',
        duracao: linha.duration_min,
        preco: Number(linha.price),
      })),
  }));

  return {
    periodo: { de: input.from, ate: input.to },
    agendamentos,
    resumo: {
      total: agendamentos.length,
      confirmados: agendamentos.filter((item) => item.status === 'confirmed').length,
      pendentes: agendamentos.filter((item) => item.status === 'pending').length,
      concluidos: agendamentos.filter((item) => item.status === 'completed').length,
      faltas: agendamentos.filter((item) => item.status === 'no_show').length,
      cancelados: agendamentos.filter((item) => item.status === 'canceled').length,
      receitaPrevista: agendamentos
        .filter((item) => !['canceled', 'no_show'].includes(item.status))
        .reduce((soma, item) => soma + item.total, 0),
    },
  };
}

export async function createAppointment(ctx: AuthContext, input: z.infer<typeof appointmentSchema>) {
  exigirProfissionalPermitido(ctx, input.professionalId);

  const profissional = await profissionalDa(ctx, input.professionalId);

  if (!profissional.active) throw new ApiError(422, 'PROFESSIONAL_INACTIVE', 'Este profissional está arquivado.');

  const servicos = await servicosDa(ctx, input.serviceIds);
  const mapa = await atendeAo(ctx, input.professionalId, input.serviceIds);
  const inicio = paraIso(input.date, input.time);
  const { itens, fim } = montarItens(servicos, mapa, inicio);

  const faixas = await gradeDoDia(ctx, input.professionalId, input.date);

  if (faixas.length === 0) {
    throw new ApiError(422, 'OUTSIDE_WORKING_HOURS', 'O profissional não trabalha neste dia.');
  }

  const minutoInicio = minutosLocais(inicio);
  const minutoFim = minutosLocais(fim);
  const diaTermina = diaLocal(fim) !== input.date;
  const cabe = faixas.some(
    (faixa) => minutoInicio >= minutosDoDia(faixa.start_time) && minutoFim <= minutosDoDia(faixa.end_time) && !diaTermina,
  );

  if (!cabe) {
    throw new ApiError(422, 'OUTSIDE_WORKING_HOURS', 'O horário escolhido está fora do expediente do profissional.');
  }

  if ((await conflitos(ctx, input.professionalId, inicio, fim)).length > 0) {
    throw new ApiError(409, 'TIME_TAKEN', 'Já existe um atendimento neste horário para este profissional.');
  }

  if ((await bloqueiosNoPeriodo(ctx, input.professionalId, inicio, fim)).length > 0) {
    throw new ApiError(409, 'TIME_BLOCKED', 'Este horário está bloqueado na agenda.');
  }

  const total = itens.reduce((soma, item) => soma + item.price, 0);

  const { data, error } = await ctx.supabase
    .from('appointments')
    .insert({
      tenant_id: ctx.tenantId,
      customer_id: input.customerId ?? null,
      customer_name: input.customerName,
      customer_phone: input.customerPhone,
      professional_id: input.professionalId,
      starts_at: inicio.toISOString(),
      ends_at: fim.toISOString(),
      status: input.status,
      origin: 'internal',
      notes: input.notes,
      total,
      created_by: ctx.userId,
    })
    .select('id')
    .single();

  if (error || !data) {
    if (error?.code === '23P01') {
      throw new ApiError(409, 'TIME_TAKEN', 'Já existe um atendimento neste horário para este profissional.');
    }

    throw falha('createAppointment', 'Não foi possível criar o agendamento.', error ?? { message: 'sem retorno' });
  }

  const id = (data as { id: string }).id;

  const itensInsert = await ctx.supabase.from('appointment_items').insert(
    itens.map((item, indice) => ({
      tenant_id: ctx.tenantId,
      appointment_id: id,
      service_id: item.serviceId,
      professional_id: input.professionalId,
      starts_at: item.startsAt.toISOString(),
      ends_at: item.endsAt.toISOString(),
      duration_min: item.duration,
      price: item.price,
      line_no: indice + 1,
    })),
  );

  if (itensInsert.error) {
    await ctx.supabase.from('appointments').delete().eq('id', id).eq('tenant_id', ctx.tenantId);
    throw falha('createAppointment', 'Não foi possível salvar os serviços do agendamento.', itensInsert.error);
  }

  await registrarStatus(ctx, id, null, input.status, 'Agendamento criado');

  return { id };
}

export async function rescheduleAppointment(ctx: AuthContext, input: z.infer<typeof rescheduleSchema>) {
  exigirProfissionalPermitido(ctx, input.professionalId);

  const { data: atual, error } = await ctx.supabase
    .from('appointments')
    .select('id, status, customer_name, starts_at, ends_at, professional_id')
    .eq('tenant_id', ctx.tenantId)
    .eq('id', input.id)
    .maybeSingle();

  if (error) throw falha('rescheduleAppointment', 'Não foi possível ler o agendamento.', error);
  if (!atual) throw new ApiError(404, 'APPOINTMENT_NOT_FOUND', 'Agendamento não encontrado.');

  const linha = atual as { id: string; status: Status; starts_at: string; professional_id: string };

  exigirProfissionalPermitido(ctx, linha.professional_id);

  if (['completed', 'canceled'].includes(linha.status)) {
    throw new ApiError(422, 'STATUS_LOCKED', 'Este agendamento não pode mais ser remarcado.');
  }

  const { data: itens, error: erroItens } = await ctx.supabase
    .from('appointment_items')
    .select('service_id, duration_min, line_no')
    .eq('tenant_id', ctx.tenantId)
    .eq('appointment_id', input.id)
    .order('line_no');

  if (erroItens) throw falha('rescheduleAppointment', 'Não foi possível ler os serviços.', erroItens);

  const servicosIds = ((itens ?? []) as { service_id: string }[]).map((item) => item.service_id);

  if (servicosIds.length === 0) throw new ApiError(422, 'NO_ITEMS', 'Agendamento sem serviços.');

  const servicos = await servicosDa(ctx, servicosIds);
  const mapa = await atendeAo(ctx, input.professionalId, servicosIds);
  const inicio = paraIso(input.date, input.time);
  const { itens: novos, fim } = montarItens(servicos, mapa, inicio);

  const faixas = await gradeDoDia(ctx, input.professionalId, input.date);

  if (faixas.length === 0) throw new ApiError(422, 'OUTSIDE_WORKING_HOURS', 'O profissional não trabalha neste dia.');

  const minutoInicio = minutosLocais(inicio);
  const minutoFim = minutosLocais(fim);
  const diaTermina = diaLocal(fim) !== input.date;

  if (
    !faixas.some(
      (faixa) => minutoInicio >= minutosDoDia(faixa.start_time) && minutoFim <= minutosDoDia(faixa.end_time) && !diaTermina,
    )
  ) {
    throw new ApiError(422, 'OUTSIDE_WORKING_HOURS', 'O horário escolhido está fora do expediente do profissional.');
  }

  if ((await conflitos(ctx, input.professionalId, inicio, fim, input.id)).length > 0) {
    throw new ApiError(409, 'TIME_TAKEN', 'Já existe um atendimento neste horário para este profissional.');
  }

  if ((await bloqueiosNoPeriodo(ctx, input.professionalId, inicio, fim)).length > 0) {
    throw new ApiError(409, 'TIME_BLOCKED', 'Este horário está bloqueado na agenda.');
  }

  const total = novos.reduce((soma, item) => soma + item.price, 0);
  const anterior = new Date(linha.starts_at).getTime();

  const { error: erroUpdate } = await ctx.supabase
    .from('appointments')
    .update({
      professional_id: input.professionalId,
      starts_at: inicio.toISOString(),
      ends_at: fim.toISOString(),
      total,
      updated_at: new Date().toISOString(),
    })
    .eq('tenant_id', ctx.tenantId)
    .eq('id', input.id);

  if (erroUpdate) {
    if (erroUpdate.code === '23P01') {
      throw new ApiError(409, 'TIME_TAKEN', 'Já existe um atendimento neste horário para este profissional.');
    }

    throw falha('rescheduleAppointment', 'Não foi possível remarcar.', erroUpdate);
  }

  await ctx.supabase.from('appointment_items').delete().eq('tenant_id', ctx.tenantId).eq('appointment_id', input.id);

  const inserir = await ctx.supabase.from('appointment_items').insert(
    novos.map((item, indice) => ({
      tenant_id: ctx.tenantId,
      appointment_id: input.id,
      service_id: item.serviceId,
      professional_id: input.professionalId,
      starts_at: item.startsAt.toISOString(),
      ends_at: item.endsAt.toISOString(),
      duration_min: item.duration,
      price: item.price,
      line_no: indice + 1,
    })),
  );

  if (inserir.error) throw falha('rescheduleAppointment', 'Não foi possível salvar os serviços.', inserir.error);

  await registrarStatus(
    ctx,
    input.id,
    linha.status,
    linha.status,
    `Remarcado de ${horaLocal(new Date(anterior))} (${diaLocal(new Date(anterior))}) para ${input.time} (${input.date})`,
  );

  return { ok: true };
}

async function registrarStatus(
  ctx: AuthContext,
  appointmentId: string,
  de: Status | null,
  para: Status,
  motivo: string,
) {
  const { data } = await ctx.supabase.auth.getUser();

  await ctx.supabase.from('appointment_status_log').insert({
    tenant_id: ctx.tenantId,
    appointment_id: appointmentId,
    from_status: de,
    to_status: para,
    reason: motivo,
    changed_by: ctx.userId,
    changed_by_email: data.user?.email ?? '',
  });
}

export async function changeStatus(ctx: AuthContext, input: z.infer<typeof statusSchema>) {
  const { data, error } = await ctx.supabase
    .from('appointments')
    .select('id, status, completed_at, professional_id')
    .eq('tenant_id', ctx.tenantId)
    .eq('id', input.id)
    .maybeSingle();

  if (error) throw falha('changeStatus', 'Não foi possível ler o agendamento.', error);
  if (!data) throw new ApiError(404, 'APPOINTMENT_NOT_FOUND', 'Agendamento não encontrado.');

  const registro = data as { status: Status; professional_id: string };

  exigirProfissionalPermitido(ctx, registro.professional_id);

  const atual = registro.status;

  if (atual === input.status) return { ok: true };

  if (!TRANSICOES[atual].includes(input.status)) {
    throw new ApiError(422, 'INVALID_TRANSITION', 'Esta mudança de status não é permitida.');
  }

  if ((input.status === 'canceled' || input.status === 'no_show') && input.reason.trim().length < 3) {
    throw new ApiError(422, 'REASON_REQUIRED', 'Informe o motivo do cancelamento ou da falta.');
  }

  const agora = new Date().toISOString();

  const { error: erro } = await ctx.supabase
    .from('appointments')
    .update({
      status: input.status,
      canceled_reason: input.status === 'canceled' ? input.reason.trim().slice(0, 300) : undefined,
      canceled_at: input.status === 'canceled' ? agora : undefined,
      completed_at: input.status === 'completed' ? agora : undefined,
      updated_at: agora,
    })
    .eq('tenant_id', ctx.tenantId)
    .eq('id', input.id);

  if (erro) throw falha('changeStatus', 'Não foi possível mudar o status.', erro);

  await registrarStatus(ctx, input.id, atual, input.status, input.reason.trim());
}

export async function getHistory(ctx: AuthContext, id: string) {
  if (ctx.restrictedProfessionalId) {
    const { data: ag, error: erroAg } = await ctx.supabase
      .from('appointments')
      .select('professional_id')
      .eq('tenant_id', ctx.tenantId)
      .eq('id', id)
      .maybeSingle();

    if (erroAg) throw falha('getHistory', 'Não foi possível validar o agendamento.', erroAg);
    if (!ag || (ag as { professional_id: string }).professional_id !== ctx.restrictedProfessionalId) {
      throw new ApiError(403, 'FORBIDDEN_PROFESSIONAL', 'Você só pode consultar o histórico da sua própria agenda.');
    }
  }

  const { data, error } = await ctx.supabase
    .from('appointment_status_log')
    .select('from_status, to_status, reason, changed_by_email, created_at')
    .eq('tenant_id', ctx.tenantId)
    .eq('appointment_id', id)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw falha('getHistory', 'Não foi possível ler o histórico.', error);

  return {
    historico: (data ?? []).map((item) => ({
      de: item.from_status,
      para: item.to_status,
      motivo: item.reason,
      por: item.changed_by_email,
      em: item.created_at,
    })),
  };
}

export async function getAvailability(
  ctx: AuthContext,
  input: { date: string; serviceIds: string[]; professionalId: string },
) {
  if (input.serviceIds.length === 0) throw new ApiError(422, 'NO_SERVICE', 'Escolha pelo menos um serviço.');

  exigirProfissionalPermitido(ctx, input.professionalId);

  const data = dataIso.safeParse(input.date);

  if (!data.success) throw new ApiError(400, 'INVALID_DATE', 'Data inválida.');

  await profissionalDa(ctx, input.professionalId);

  const servicos = await servicosDa(ctx, input.serviceIds);
  const mapa = await atendeAo(ctx, input.professionalId, input.serviceIds);
  const faixas = await gradeDoDia(ctx, input.professionalId, input.date);

  if (faixas.length === 0) {
    return { horarios: [], motivo: 'sem_grade' };
  }

  const [{ data: config }] = await Promise.all([
    ctx.supabase.from('agenda_settings').select('slot_step_min, min_notice_hours, max_days_ahead').eq('tenant_id', ctx.tenantId).maybeSingle(),
  ]);

  const passo = (config as { slot_step_min?: number } | null)?.slot_step_min ?? 15;
  const antecedencia = (config as { min_notice_hours?: number } | null)?.min_notice_hours ?? 0;
  const janela = (config as { max_days_ahead?: number } | null)?.max_days_ahead ?? 60;

  const hoje = diaLocal(new Date());
  const limite = new Date(Date.now() + janela * 86_400_000);

  if (input.date < hoje || new Date(`${input.date}T23:59:59${OFFSET}`) > limite) {
    return { horarios: [], motivo: 'fora_janela' };
  }

  const base = new Date(`${input.date}T00:00:00${OFFSET}`);
  const diaInteiroInicio = base;
  const diaInteiroFim = new Date(base.getTime() + 86_400_000);

  const ocupados = await conflitos(ctx, input.professionalId, diaInteiroInicio, diaInteiroFim);
  const bloqueados = await bloqueiosNoPeriodo(ctx, input.professionalId, diaInteiroInicio, diaInteiroFim);

  const minimo = Date.now() + antecedencia * 3_600_000;
  const horarios: string[] = [];

  for (const faixa of faixas) {
    const inicioFaixa = minutosDoDia(faixa.start_time);
    const fimFaixa = minutosDoDia(faixa.end_time);

    for (let minuto = inicioFaixa; minuto + passo <= fimFaixa; minuto += passo) {
      const horaTexto = `${String(Math.floor(minuto / 60)).padStart(2, '0')}:${String(minuto % 60).padStart(2, '0')}`;
      const inicio = paraIso(input.date, horaTexto);

      if (inicio.getTime() < minimo) continue;

      const { fim } = montarItens(servicos, mapa, inicio);

      if (diaLocal(fim) !== input.date || minutosLocais(fim) > fimFaixa) continue;

      const colide =
        ocupados.some((item) => inicio < new Date(item.ends_at) && fim > new Date(item.starts_at)) ||
        bloqueados.some((item) => inicio < new Date(item.ends_at) && fim > new Date(item.starts_at));

      if (!colide) horarios.push(horaTexto);
    }
  }

  return { horarios: [...new Set(horarios)].sort(), motivo: null };
}

export async function getWaitlist(ctx: AuthContext) {
  let consulta = ctx.supabase
    .from('waitlist')
    .select('id, customer_name, customer_phone, service_id, professional_id, desired_from, desired_to, notes, notified_at, created_at, services(name), professionals(name)')
    .eq('tenant_id', ctx.tenantId)
    .gte('desired_to', diaLocal(new Date()))
    .order('desired_from')
    .limit(200);

  if (ctx.restrictedProfessionalId) {
    consulta = consulta.eq('professional_id', ctx.restrictedProfessionalId);
  }

  const { data, error } = await consulta;

  if (error) throw falha('getWaitlist', 'Não foi possível ler a lista de espera.', error);

  return {
    espera: (data ?? []).map((item) => ({
      id: item.id,
      cliente: item.customer_name,
      telefone: item.customer_phone,
      servico: (item.services as { name?: string } | null)?.name ?? '',
      profissional: (item.professionals as { name?: string } | null)?.name ?? '',
      de: item.desired_from,
      ate: item.desired_to,
      observacoes: item.notes,
      avisadoEm: item.notified_at,
      criadoEm: item.created_at,
    })),
  };
}

export async function addToWaitlist(ctx: AuthContext, input: z.infer<typeof waitlistSchema>) {
  if (input.desiredTo < input.desiredFrom) {
    throw new ApiError(422, 'INVALID_RANGE', 'A data final precisa ser depois da inicial.');
  }

  const professionalId = ctx.restrictedProfessionalId ?? input.professionalId ?? null;

  const { error } = await ctx.supabase.from('waitlist').insert({
    tenant_id: ctx.tenantId,
    customer_name: input.customerName,
    customer_phone: input.customerPhone,
    service_id: input.serviceId ?? null,
    professional_id: professionalId,
    desired_from: input.desiredFrom,
    desired_to: input.desiredTo,
    notes: input.notes,
  });

  if (error) throw falha('addToWaitlist', 'Não foi possível incluir na lista de espera.', error);
}

export async function removeFromWaitlist(ctx: AuthContext, id: string) {
  let consulta = ctx.supabase.from('waitlist').delete().eq('id', id).eq('tenant_id', ctx.tenantId);

  if (ctx.restrictedProfessionalId) {
    consulta = consulta.eq('professional_id', ctx.restrictedProfessionalId);
  }

  const { error } = await consulta;

  if (error) throw falha('removeFromWaitlist', 'Não foi possível remover da lista de espera.', error);
}
