import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { membrosDaEquipe } from '@/server/modules/employee-discount';
import { SEGMENTOS, termosDoSegmento } from '@/app/lib/agendaSegmentos';

const SEGMENTOS_VALIDOS = SEGMENTOS.map((item) => item.valor) as [string, ...string[]];
const SLUGS_RESERVADOS = ['admin', 'api', 'app', 'login', 'agendar', 'www', 'dashboard', 'pdv', 'caixa'];
const horario = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const texto = (max: number) => z.string().trim().max(max);
const cor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const termo = texto(30).min(2);

export const settingsSchema = z.object({
  segment: z.enum(SEGMENTOS_VALIDOS),
  terms: z.object({
    profissional: termo,
    profissionais: termo,
    cliente: termo,
    clientes: termo,
    atendimento: termo,
    atendimentos: termo,
  }),
  slotStepMin: z.number().int().refine((valor) => [5, 10, 15, 20, 30, 60].includes(valor)),
  minNoticeHours: z.number().int().min(0).max(720),
  maxDaysAhead: z.number().int().min(1).max(365),
  cancelWindowHours: z.number().int().min(0).max(720),
  autoConfirm: z.boolean(),
  depositMethod: z.enum(['none', 'pix', 'card']),
  reminderWhatsapp: z.boolean(),
  reminderEmail: z.boolean(),
  reminderHours: z.array(z.number().int().min(1).max(168)).max(3),
  address: texto(240),
  addressPlaceId: texto(200).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  phone: texto(30),
  publicEnabled: z.boolean(),
  publicSlug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{2,39}$/).nullable(),
  welcomeText: texto(500),
});

export type AgendaSettings = z.infer<typeof settingsSchema>;

export const categorySchema = z.object({
  id: z.string().uuid().optional(),
  name: texto(80).min(1),
  sortOrder: z.number().int().min(0).max(9999).default(0),
});

export const serviceSchema = z
  .object({
    id: z.string().uuid().optional(),
    categoryId: z.string().uuid().nullable(),
    name: texto(120).min(1),
    description: texto(500).default(''),
    durationMin: z.number().int().min(5).max(720),
    bufferBeforeMin: z.number().int().min(0).max(240).default(0),
    bufferAfterMin: z.number().int().min(0).max(240).default(0),
    price: z.number().min(0).max(1_000_000),
    commissionPct: z.number().min(0).max(100).nullable().default(null),
    cost: z.number().min(0).max(1_000_000).default(0),
    depositType: z.enum(['none', 'percent', 'fixed']).default('none'),
    depositValue: z.number().min(0).max(1_000_000).default(0),
    modality: z.enum(['unit', 'home', 'online']).default('unit'),
    onlineBookable: z.boolean().default(true),
    color: cor.default('#9333ea'),
    active: z.boolean().default(true),
  })
  .refine((valor) => valor.depositType !== 'percent' || valor.depositValue <= 100, {
    message: 'O sinal em percentual não pode passar de 100%.',
    path: ['depositValue'],
  });

export const professionalSchema = z.object({
  id: z.string().uuid().optional(),
  name: texto(120).min(1),
  roleTitle: texto(80).default(''),
  bio: texto(600).default(''),
  photoUrl: texto(500).default(''),
  color: cor.default('#9333ea'),
  phone: texto(30).default(''),
  email: texto(160).default(''),
  memberUserId: z.string().uuid().nullable(),
  acceptsOnline: z.boolean().default(true),
  active: z.boolean().default(true),
  services: z
    .array(
      z.object({
        serviceId: z.string().uuid(),
        priceOverride: z.number().min(0).max(1_000_000).nullable().default(null),
        durationOverride: z.number().int().min(5).max(720).nullable().default(null),
        commissionPct: z.number().min(0).max(100).nullable().default(null),
      }),
    )
    .max(300),
  hours: z
    .array(z.object({ weekday: z.number().int().min(0).max(6), start: horario, end: horario }))
    .max(70),
});

export const blockSchema = z.object({
  professionalId: z.string().uuid().nullable(),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  reason: texto(160).default(''),
});

export const templateSchema = z.object({
  segment: z.enum(SEGMENTOS_VALIDOS),
  applyTerms: z.boolean().default(true),
  applyServices: z.boolean().default(true),
});

function falha(onde: string, mensagem: string, error: { message: string }) {
  console.error(JSON.stringify({ level: 'ERROR', where: onde, message: error.message }));

  return new ApiError(500, 'AGENDA_FAILED', mensagem);
}

const minutos = (valor: string) => Number(valor.slice(0, 2)) * 60 + Number(valor.slice(3, 5));

type SettingsRow = {
  segment: string;
  terms: Record<string, string> | null;
  slot_step_min: number;
  min_notice_hours: number;
  max_days_ahead: number;
  cancel_window_hours: number;
  auto_confirm: boolean;
  deposit_method: 'none' | 'pix' | 'card';
  reminder_whatsapp: boolean;
  reminder_email: boolean;
  reminder_hours: number[] | null;
  address: string;
  address_place_id: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  public_enabled: boolean;
  public_slug: string | null;
  welcome_text: string;
};

function padraoDeConfiguracao(): AgendaSettings {
  return {
    segment: 'beleza',
    terms: termosDoSegmento('beleza'),
    slotStepMin: 15,
    minNoticeHours: 2,
    maxDaysAhead: 60,
    cancelWindowHours: 12,
    autoConfirm: true,
    depositMethod: 'none',
    reminderWhatsapp: true,
    reminderEmail: true,
    reminderHours: [24, 2],
    address: '',
    addressPlaceId: null,
    latitude: null,
    longitude: null,
    phone: '',
    publicEnabled: false,
    publicSlug: null,
    welcomeText: '',
  };
}

export async function getAgendaSettings(ctx: AuthContext) {
  const { data, error } = await ctx.supabase
    .from('agenda_settings')
    .select(
      'segment, terms, slot_step_min, min_notice_hours, max_days_ahead, cancel_window_hours, auto_confirm, deposit_method, reminder_whatsapp, reminder_email, reminder_hours, address, address_place_id, latitude, longitude, phone, public_enabled, public_slug, welcome_text',
    )
    .eq('tenant_id', ctx.tenantId)
    .maybeSingle();

  if (error) throw falha('getAgendaSettings', 'Não foi possível ler as configurações da agenda.', error);

  if (!data) return { configurado: false, settings: padraoDeConfiguracao() };

  const linha = data as unknown as SettingsRow;
  const termos = { ...termosDoSegmento(linha.segment), ...(linha.terms ?? {}) };

  return {
    configurado: true,
    settings: {
      segment: linha.segment,
      terms: termos,
      slotStepMin: linha.slot_step_min,
      minNoticeHours: linha.min_notice_hours,
      maxDaysAhead: linha.max_days_ahead,
      cancelWindowHours: linha.cancel_window_hours,
      autoConfirm: linha.auto_confirm,
      depositMethod: linha.deposit_method,
      reminderWhatsapp: linha.reminder_whatsapp,
      reminderEmail: linha.reminder_email,
      reminderHours: linha.reminder_hours ?? [],
      address: linha.address,
      addressPlaceId: linha.address_place_id,
      latitude: linha.latitude === null ? null : Number(linha.latitude),
      longitude: linha.longitude === null ? null : Number(linha.longitude),
      phone: linha.phone,
      publicEnabled: linha.public_enabled,
      publicSlug: linha.public_slug,
      welcomeText: linha.welcome_text,
    } as AgendaSettings,
  };
}

export async function saveAgendaSettings(ctx: AuthContext, input: AgendaSettings) {
  if (input.publicSlug && SLUGS_RESERVADOS.includes(input.publicSlug)) {
    throw new ApiError(422, 'SLUG_RESERVED', 'Este endereço é reservado. Escolha outro.');
  }

  if (input.publicEnabled && !input.publicSlug) {
    throw new ApiError(422, 'SLUG_REQUIRED', 'Defina o endereço da página pública antes de ativá-la.');
  }

  const { error } = await ctx.supabase.from('agenda_settings').upsert(
    {
      tenant_id: ctx.tenantId,
      segment: input.segment,
      terms: input.terms,
      slot_step_min: input.slotStepMin,
      min_notice_hours: input.minNoticeHours,
      max_days_ahead: input.maxDaysAhead,
      cancel_window_hours: input.cancelWindowHours,
      auto_confirm: input.autoConfirm,
      deposit_method: input.depositMethod,
      reminder_whatsapp: input.reminderWhatsapp,
      reminder_email: input.reminderEmail,
      reminder_hours: [...new Set(input.reminderHours)].sort((a, b) => b - a),
      address: input.address,
      address_place_id: input.addressPlaceId ?? null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      phone: input.phone,
      public_enabled: input.publicEnabled,
      public_slug: input.publicSlug,
      welcome_text: input.welcomeText,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'tenant_id' },
  );

  if (error) {
    if (error.code === '23505') {
      throw new ApiError(409, 'SLUG_TAKEN', 'Este endereço já está em uso por outra loja.');
    }

    throw falha('saveAgendaSettings', 'Não foi possível salvar as configurações.', error);
  }
}

export async function getCatalog(ctx: AuthContext) {
  const [categorias, servicos] = await Promise.all([
    ctx.supabase
      .from('service_categories')
      .select('id, name, sort_order')
      .eq('tenant_id', ctx.tenantId)
      .order('sort_order')
      .order('name'),
    ctx.supabase
      .from('services')
      .select(
        'id, category_id, name, description, duration_min, buffer_before_min, buffer_after_min, price, cost, commission_pct, deposit_type, deposit_value, modality, online_bookable, color, active',
      )
      .eq('tenant_id', ctx.tenantId)
      .order('name'),
  ]);

  if (categorias.error) throw falha('getCatalog', 'Não foi possível ler as categorias.', categorias.error);
  if (servicos.error) throw falha('getCatalog', 'Não foi possível ler os serviços.', servicos.error);

  type CategoriaRow = { id: string; name: string; sort_order: number };
  type ServicoRow = {
    id: string;
    category_id: string | null;
    name: string;
    description: string;
    duration_min: number;
    buffer_before_min: number;
    buffer_after_min: number;
    price: number;
    cost: number;
    commission_pct: number | null;
    deposit_type: 'none' | 'percent' | 'fixed';
    deposit_value: number;
    modality: 'unit' | 'home' | 'online';
    online_bookable: boolean;
    color: string;
    active: boolean;
  };

  return {
    categorias: ((categorias.data ?? []) as unknown as CategoriaRow[]).map((item) => ({
      id: item.id,
      name: item.name,
      sortOrder: item.sort_order,
    })),
    servicos: ((servicos.data ?? []) as unknown as ServicoRow[]).map((item) => ({
      id: item.id,
      categoryId: item.category_id,
      name: item.name,
      description: item.description,
      durationMin: item.duration_min,
      bufferBeforeMin: item.buffer_before_min,
      bufferAfterMin: item.buffer_after_min,
      price: Number(item.price),
      cost: Number(item.cost),
      commissionPct: item.commission_pct === null ? null : Number(item.commission_pct),
      depositType: item.deposit_type,
      depositValue: Number(item.deposit_value),
      modality: item.modality,
      onlineBookable: item.online_bookable,
      color: item.color,
      active: item.active,
    })),
  };
}

export async function saveCategory(ctx: AuthContext, input: z.infer<typeof categorySchema>) {
  const linha = { tenant_id: ctx.tenantId, name: input.name, sort_order: input.sortOrder };
  const { error } = input.id
    ? await ctx.supabase.from('service_categories').update(linha).eq('id', input.id).eq('tenant_id', ctx.tenantId)
    : await ctx.supabase.from('service_categories').insert(linha);

  if (error) {
    if (error.code === '23505') throw new ApiError(409, 'CATEGORY_EXISTS', 'Já existe uma categoria com este nome.');

    throw falha('saveCategory', 'Não foi possível salvar a categoria.', error);
  }
}

export async function deleteCategory(ctx: AuthContext, id: string) {
  const { count } = await ctx.supabase
    .from('services')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', ctx.tenantId)
    .eq('category_id', id);

  if ((count ?? 0) > 0) {
    throw new ApiError(409, 'CATEGORY_IN_USE', 'Mova ou arquive os serviços desta categoria antes de excluí-la.');
  }

  const { error } = await ctx.supabase.from('service_categories').delete().eq('id', id).eq('tenant_id', ctx.tenantId);

  if (error) throw falha('deleteCategory', 'Não foi possível excluir a categoria.', error);
}

export async function saveService(ctx: AuthContext, input: z.infer<typeof serviceSchema>) {
  const linha = {
    tenant_id: ctx.tenantId,
    category_id: input.categoryId,
    name: input.name,
    description: input.description,
    duration_min: input.durationMin,
    buffer_before_min: input.bufferBeforeMin,
    buffer_after_min: input.bufferAfterMin,
    price: input.price,
    cost: input.cost,
    commission_pct: input.commissionPct,
    deposit_type: input.depositType,
    deposit_value: input.depositType === 'none' ? 0 : input.depositValue,
    modality: input.modality,
    online_bookable: input.onlineBookable,
    color: input.color,
    active: input.active,
    updated_at: new Date().toISOString(),
  };

  const { error } = input.id
    ? await ctx.supabase.from('services').update(linha).eq('id', input.id).eq('tenant_id', ctx.tenantId)
    : await ctx.supabase.from('services').insert(linha);

  if (error) throw falha('saveService', 'Não foi possível salvar o serviço.', error);
}

export async function archiveService(ctx: AuthContext, id: string) {
  const { error } = await ctx.supabase
    .from('services')
    .update({ active: false, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', ctx.tenantId);

  if (error) throw falha('archiveService', 'Não foi possível arquivar o serviço.', error);
}

type ProfRow = {
  id: string;
  member_user_id: string | null;
  name: string;
  role_title: string;
  bio: string;
  photo_url: string;
  color: string;
  phone: string;
  email: string;
  accepts_online: boolean;
  active: boolean;
  professional_services: { service_id: string; price_override: number | null; duration_override: number | null; commission_pct: number | null }[] | null;
  professional_hours: { weekday: number; start_time: string; end_time: string }[] | null;
};

export async function getProfessionals(ctx: AuthContext) {
  let consulta = ctx.supabase
    .from('professionals')
    .select(
      'id, member_user_id, name, role_title, bio, photo_url, color, phone, email, accepts_online, active, professional_services(service_id, price_override, duration_override, commission_pct), professional_hours(weekday, start_time, end_time)',
    )
    .eq('tenant_id', ctx.tenantId)
    .order('name');

  if (ctx.restrictedProfessionalId) {
    consulta = consulta.eq('id', ctx.restrictedProfessionalId);
  }

  const { data, error } = await consulta;

  if (error) throw falha('getProfessionals', 'Não foi possível ler os profissionais.', error);

  const membros = ctx.role === 'cashier' ? [] : await membrosDaEquipe(ctx);

  return {
    restritoAoProfissionalId: ctx.restrictedProfessionalId,
    profissionais: ((data ?? []) as unknown as ProfRow[]).map((item) => ({
      id: item.id,
      memberUserId: item.member_user_id,
      name: item.name,
      roleTitle: item.role_title,
      bio: item.bio,
      photoUrl: item.photo_url,
      color: item.color,
      phone: item.phone,
      email: item.email,
      acceptsOnline: item.accepts_online,
      active: item.active,
      services: (item.professional_services ?? []).map((servico) => ({
        serviceId: servico.service_id,
        priceOverride: servico.price_override === null ? null : Number(servico.price_override),
        durationOverride: servico.duration_override,
        commissionPct: servico.commission_pct === null ? null : Number(servico.commission_pct),
      })),
      hours: (item.professional_hours ?? [])
        .map((faixa) => ({
          weekday: faixa.weekday,
          start: faixa.start_time.slice(0, 5),
          end: faixa.end_time.slice(0, 5),
        }))
        .sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start)),
    })),
    membros: membros.map((item) => ({ userId: item.user_id, email: item.email, role: item.role })),
  };
}

export async function saveProfessional(ctx: AuthContext, input: z.infer<typeof professionalSchema>) {
  const porDia = new Map<number, { inicio: number; fim: number }[]>();

  for (const faixa of input.hours) {
    const inicio = minutos(faixa.start);
    const fim = minutos(faixa.end);

    if (fim <= inicio) {
      throw new ApiError(422, 'INVALID_HOURS', 'O horário final precisa ser depois do inicial.');
    }

    const lista = porDia.get(faixa.weekday) ?? [];

    if (lista.some((outra) => inicio < outra.fim && fim > outra.inicio)) {
      throw new ApiError(422, 'OVERLAPPING_HOURS', 'Há faixas de horário sobrepostas no mesmo dia.');
    }

    lista.push({ inicio, fim });
    porDia.set(faixa.weekday, lista);
  }

  if (new Set(input.services.map((item) => item.serviceId)).size !== input.services.length) {
    throw new ApiError(422, 'DUPLICATE_SERVICE', 'Há serviços repetidos na lista do profissional.');
  }

  if (input.memberUserId) {
    const membros = await membrosDaEquipe(ctx);

    if (!membros.some((item) => item.user_id === input.memberUserId)) {
      throw new ApiError(422, 'MEMBER_NOT_FOUND', 'O usuário escolhido não faz parte da equipe.');
    }
  }

  const linha = {
    tenant_id: ctx.tenantId,
    member_user_id: input.memberUserId,
    name: input.name,
    role_title: input.roleTitle,
    bio: input.bio,
    photo_url: input.photoUrl,
    color: input.color,
    phone: input.phone,
    email: input.email,
    accepts_online: input.acceptsOnline,
    active: input.active,
    updated_at: new Date().toISOString(),
  };

  let id = input.id;

  if (id) {
    const { error } = await ctx.supabase.from('professionals').update(linha).eq('id', id).eq('tenant_id', ctx.tenantId);

    if (error) {
      if (error.code === '23505') throw new ApiError(409, 'MEMBER_LINKED', 'Este usuário já está vinculado a outro profissional.');

      throw falha('saveProfessional', 'Não foi possível salvar o profissional.', error);
    }
  } else {
    const { data, error } = await ctx.supabase.from('professionals').insert(linha).select('id').single();

    if (error || !data) {
      if (error?.code === '23505') throw new ApiError(409, 'MEMBER_LINKED', 'Este usuário já está vinculado a outro profissional.');

      throw falha('saveProfessional', 'Não foi possível salvar o profissional.', error ?? { message: 'sem retorno' });
    }

    id = (data as { id: string }).id;
  }

  const apagarServicos = await ctx.supabase
    .from('professional_services')
    .delete()
    .eq('professional_id', id)
    .eq('tenant_id', ctx.tenantId);

  if (apagarServicos.error) throw falha('saveProfessional', 'Não foi possível atualizar os serviços.', apagarServicos.error);

  if (input.services.length > 0) {
    const inserir = await ctx.supabase.from('professional_services').insert(
      input.services.map((item) => ({
        tenant_id: ctx.tenantId,
        professional_id: id,
        service_id: item.serviceId,
        price_override: item.priceOverride,
        duration_override: item.durationOverride,
        commission_pct: item.commissionPct,
      })),
    );

    if (inserir.error) throw falha('saveProfessional', 'Não foi possível atualizar os serviços.', inserir.error);
  }

  const apagarHorarios = await ctx.supabase
    .from('professional_hours')
    .delete()
    .eq('professional_id', id)
    .eq('tenant_id', ctx.tenantId);

  if (apagarHorarios.error) throw falha('saveProfessional', 'Não foi possível atualizar os horários.', apagarHorarios.error);

  if (input.hours.length > 0) {
    const inserir = await ctx.supabase.from('professional_hours').insert(
      input.hours.map((faixa) => ({
        tenant_id: ctx.tenantId,
        professional_id: id,
        weekday: faixa.weekday,
        start_time: faixa.start,
        end_time: faixa.end,
      })),
    );

    if (inserir.error) throw falha('saveProfessional', 'Não foi possível atualizar os horários.', inserir.error);
  }

  return id;
}

export async function archiveProfessional(ctx: AuthContext, id: string) {
  const { error } = await ctx.supabase
    .from('professionals')
    .update({ active: false, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', ctx.tenantId);

  if (error) throw falha('archiveProfessional', 'Não foi possível arquivar o profissional.', error);
}

type BlockRow = {
  id: string;
  professional_id: string | null;
  starts_at: string;
  ends_at: string;
  reason: string;
};

export async function getBlocks(ctx: AuthContext) {
  const desde = new Date(Date.now() - 2 * 86_400_000).toISOString();

  let consulta = ctx.supabase
    .from('time_blocks')
    .select('id, professional_id, starts_at, ends_at, reason')
    .eq('tenant_id', ctx.tenantId)
    .gte('ends_at', desde)
    .order('starts_at')
    .limit(500);

  if (ctx.restrictedProfessionalId) {
    consulta = consulta.or(`professional_id.eq.${ctx.restrictedProfessionalId},professional_id.is.null`);
  }

  const { data, error } = await consulta;

  if (error) throw falha('getBlocks', 'Não foi possível ler os bloqueios.', error);

  return {
    bloqueios: ((data ?? []) as unknown as BlockRow[]).map((item) => ({
      id: item.id,
      professionalId: item.professional_id,
      startsAt: item.starts_at,
      endsAt: item.ends_at,
      reason: item.reason,
    })),
  };
}

export async function saveBlock(ctx: AuthContext, input: z.infer<typeof blockSchema>) {
  if (new Date(input.endsAt) <= new Date(input.startsAt)) {
    throw new ApiError(422, 'INVALID_RANGE', 'O fim do bloqueio precisa ser depois do início.');
  }

  const { error } = await ctx.supabase.from('time_blocks').insert({
    tenant_id: ctx.tenantId,
    professional_id: input.professionalId,
    starts_at: input.startsAt,
    ends_at: input.endsAt,
    reason: input.reason,
    created_by: ctx.userId,
  });

  if (error) throw falha('saveBlock', 'Não foi possível salvar o bloqueio.', error);
}

export async function deleteBlock(ctx: AuthContext, id: string) {
  const { error } = await ctx.supabase.from('time_blocks').delete().eq('id', id).eq('tenant_id', ctx.tenantId);

  if (error) throw falha('deleteBlock', 'Não foi possível excluir o bloqueio.', error);
}

export async function applySegmentTemplate(ctx: AuthContext, input: z.infer<typeof templateSchema>) {
  const modelo = SEGMENTOS.find((item) => item.valor === input.segment);

  if (!modelo) throw new ApiError(400, 'SEGMENT_NOT_FOUND', 'Segmento desconhecido.');

  const atual = await getAgendaSettings(ctx);

  if (input.applyTerms || !atual.configurado) {
    await saveAgendaSettings(ctx, {
      ...atual.settings,
      segment: input.segment,
      terms: input.applyTerms ? modelo.termos : atual.settings.terms,
    });
  }

  let categoriasCriadas = 0;
  let servicosCriados = 0;

  if (input.applyServices) {
    const catalogo = await getCatalog(ctx);
    const categorias = new Map(catalogo.categorias.map((item) => [item.name.trim().toLowerCase(), item.id]));
    const servicos = new Set(catalogo.servicos.map((item) => item.name.trim().toLowerCase()));

    for (const categoria of modelo.categorias) {
      const chave = categoria.nome.toLowerCase();
      let categoriaId = categorias.get(chave);

      if (!categoriaId) {
        const { data, error } = await ctx.supabase
          .from('service_categories')
          .insert({ tenant_id: ctx.tenantId, name: categoria.nome, sort_order: categorias.size })
          .select('id')
          .single();

        if (error || !data) throw falha('applySegmentTemplate', 'Não foi possível criar as categorias.', error ?? { message: 'sem retorno' });

        categoriaId = (data as { id: string }).id;
        categorias.set(chave, categoriaId);
        categoriasCriadas += 1;
      }

      const novos = categoria.servicos.filter((servico) => !servicos.has(servico.nome.toLowerCase()));

      if (novos.length === 0) continue;

      const { error } = await ctx.supabase.from('services').insert(
        novos.map((servico) => ({
          tenant_id: ctx.tenantId,
          category_id: categoriaId,
          name: servico.nome,
          duration_min: servico.duracao,
          modality: servico.modalidade ?? 'unit',
          price: 0,
        })),
      );

      if (error) throw falha('applySegmentTemplate', 'Não foi possível criar os serviços.', error);

      novos.forEach((servico) => servicos.add(servico.nome.toLowerCase()));
      servicosCriados += novos.length;
    }
  }

  return { categoriasCriadas, servicosCriados };
}
