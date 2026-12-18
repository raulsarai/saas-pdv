import { z } from 'zod';
import { withPlatformAdmin } from '@/server/http/with-platform-admin';
import { ApiError } from '@/server/http/api-error';
import { lerFiltros } from '@/server/modules/leads-consulta';
import { normalizarTelefone } from '@/server/modules/whatsapp';

const STATUS = ['new', 'contacted', 'qualified', 'trial', 'won', 'lost', 'disqualified'] as const;

export const GET = withPlatformAdmin(async (req, ctx) => {
  const url = new URL(req.url);
  const filtros = lerFiltros(url);
  const status = url.searchParams.get('status');
  const scoreMin = Number(url.searchParams.get('scoreMin'));
  const pagina = Math.max(1, Number(url.searchParams.get('pagina')) || 1);
  const limite = 25;
  const ordem = url.searchParams.get('ordem');

  const { data, error } = await ctx.supabase.rpc('admin_leads_lista', {
    p_ini: new Date(filtros.iniTs).toISOString(),
    p_fim: new Date(filtros.fimTs).toISOString(),
    p_uf: filtros.uf,
    p_segmento: filtros.segmento,
    p_fonte: filtros.fonte,
    p_plano: filtros.plano,
    p_tipo: filtros.tipo,
    p_status: status && (STATUS as readonly string[]).includes(status) ? status : null,
    p_score_min: Number.isFinite(scoreMin) && scoreMin > 0 ? Math.min(100, scoreMin) : null,
    p_busca: (url.searchParams.get('busca') ?? '').slice(0, 80) || null,
    p_so_telefone: url.searchParams.get('soTelefone') === '1',
    p_so_cnpj: url.searchParams.get('soCnpj') === '1',
    p_ordem: ordem && ['recentes', 'score', 'followup', 'nome'].includes(ordem) ? ordem : 'recentes',
    p_limite: limite,
    p_deslocamento: (pagina - 1) * limite,
  });

  if (error) {
    console.error(JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'admin.leads.lista', message: error.message }));
    throw new ApiError(500, 'ADMIN_LOAD_FAILED', 'Não foi possível carregar os leads.');
  }

  const linhas = (data ?? []) as { total: number }[];

  return Response.json(
    { linhas, total: linhas[0] ? Number(linhas[0].total) : 0, pagina, limite },
    { headers: { 'Cache-Control': 'no-store' } }
  );
});

const chave = z.string().regex(/^[tp]:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Lead inválido.');
const status = z.enum(STATUS);
const opcional = (max: number) => z.string().trim().max(max).nullish();

const schema = z.discriminatedUnion('acao', [
  z.object({
    acao: z.literal('crm'),
    chave,
    status: status.nullable(),
    ownerId: z.string().uuid().nullable(),
    motivo: opcional(200),
    followup: z.string().nullable(),
  }),
  z.object({
    acao: z.literal('nota'),
    chave,
    canal: z.enum(['whatsapp', 'call', 'email', 'note']),
    texto: z.string().trim().min(1, 'Escreva a anotação.').max(1000),
    followup: z.string().nullable(),
  }),
  z.object({
    acao: z.literal('lote'),
    chaves: z.array(chave).min(1).max(200),
    status: status.nullable(),
    ownerId: z.string().uuid().nullable(),
    motivo: opcional(200),
  }),
  z.object({
    acao: z.literal('criar'),
    nome: z.string().trim().min(2, 'Informe o nome.').max(120),
    email: z.string().trim().email('E-mail inválido.').max(160).nullish().or(z.literal('')),
    telefone: opcional(30),
    empresa: opcional(120),
    cnpj: opcional(20),
    segmento: opcional(40),
    tipoNegocio: z.enum(['comercio', 'servico', 'ambos']).nullish(),
    uf: z.string().trim().length(2).nullish().or(z.literal('')),
    cidade: opcional(80),
    fonte: opcional(40),
    meio: opcional(40),
    campanha: opcional(80),
    observacao: opcional(500),
    consentimento: z.literal(true, { message: 'Confirme que a pessoa autorizou o contato.' }),
  }),
  z.object({ acao: z.literal('excluir'), id: z.string().uuid() }),
]);

function dataHora(valor: string | null | undefined) {
  if (!valor) return null;

  const data = new Date(valor);

  return Number.isNaN(data.getTime()) ? null : data.toISOString();
}

export const POST = withPlatformAdmin(async (req, ctx) => {
  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json(
      { code: 'VALIDATION_ERROR', message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const dados = entrada.data;

  if (dados.acao === 'crm') {
    const { error } = await ctx.supabase.rpc('admin_lead_crm_salvar', {
      p_lead_key: dados.chave,
      p_status: dados.status,
      p_owner_id: dados.ownerId,
      p_lost_reason: dados.motivo ?? null,
      p_next_followup_at: dataHora(dados.followup),
    });

    if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

    return Response.json({ ok: true });
  }

  if (dados.acao === 'nota') {
    const { error } = await ctx.supabase.rpc('admin_lead_nota_criar', {
      p_lead_key: dados.chave,
      p_canal: dados.canal,
      p_texto: dados.texto,
      p_followup: dataHora(dados.followup),
    });

    if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

    return Response.json({ ok: true });
  }

  if (dados.acao === 'lote') {
    const { data, error } = await ctx.supabase.rpc('admin_leads_lote', {
      p_lead_keys: dados.chaves,
      p_status: dados.status,
      p_owner_id: dados.ownerId,
      p_lost_reason: dados.motivo ?? null,
    });

    if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

    return Response.json({ ok: true, atualizados: data });
  }

  if (dados.acao === 'excluir') {
    const { error } = await ctx.supabase.rpc('admin_prospect_excluir', { p_id: dados.id });

    if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

    return Response.json({ ok: true });
  }

  const telefone = dados.telefone ? normalizarTelefone(dados.telefone) : null;

  if (dados.telefone && !/^\d{10,15}$/.test(telefone ?? '')) {
    return Response.json({ code: 'VALIDATION_ERROR', message: 'Telefone inválido. Use DDD e número.' }, { status: 422 });
  }

  const { data, error } = await ctx.supabase.rpc('admin_prospect_criar', {
    p_nome: dados.nome,
    p_email: dados.email || null,
    p_telefone: telefone,
    p_empresa: dados.empresa ?? null,
    p_cnpj: dados.cnpj ?? null,
    p_segmento: dados.segmento ?? null,
    p_tipo_negocio: dados.tipoNegocio ?? null,
    p_uf: dados.uf || null,
    p_cidade: dados.cidade ?? null,
    p_fonte: dados.fonte ?? 'manual',
    p_meio: dados.meio ?? null,
    p_campanha: dados.campanha ?? null,
    p_observacao: dados.observacao ?? null,
    p_consent_origem: 'painel',
  });

  if (error) throw new ApiError(400, 'ADMIN_ACTION_FAILED', error.message);

  return Response.json({ ok: true, chave: data }, { status: 201 });
});
