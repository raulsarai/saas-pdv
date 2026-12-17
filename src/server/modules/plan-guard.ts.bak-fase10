import { ApiError } from '@/server/http/api-error';
import { adminClient } from '@/server/supabase-admin';
import { libera, NOME_PLANO, RECURSOS, type Plano, type Recurso } from '@/app/lib/planos';

type LinhaAssinatura = {
  plan_id: string | null;
  status: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
};

const PLANOS: Plano[] = ['essencial', 'pro', 'scale'];

// Escrita (POST, PUT, PATCH, DELETE) nestas rotas exige o recurso. Leitura continua liberada.
const REGRAS_ESCRITA: { prefixo: string; recurso: Recurso }[] = [
  { prefixo: '/api/v1/commissions', recurso: 'comissoes.modulo' },
  { prefixo: '/api/v1/agenda', recurso: 'agenda.modulo' },
  { prefixo: '/api/v1/materials', recurso: 'estoque.insumos' },
  { prefixo: '/api/v1/promotions', recurso: 'estoque.promocoes' },
  { prefixo: '/api/v1/stock/losses', recurso: 'estoque.perdas' },
];

export function calcularPlano(linha: LinhaAssinatura | null): Plano {
  if (!linha) return 'essencial';

  const agora = Date.now();
  const contratado = PLANOS.includes(linha.plan_id as Plano) ? (linha.plan_id as Plano) : 'essencial';

  if (linha.status === 'active' || linha.status === 'exempt' || linha.status === 'past_due') return contratado;

  if (linha.status === 'trialing') {
    const fim = linha.trial_ends_at ? new Date(linha.trial_ends_at).getTime() : 0;

    return fim > agora ? 'pro' : 'essencial';
  }

  if (linha.status === 'canceled' && linha.current_period_end) {
    return new Date(linha.current_period_end).getTime() > agora ? contratado : 'essencial';
  }

  return 'essencial';
}

export async function planoDoTenant(tenantId: string): Promise<Plano> {
  const admin = adminClient();

  if (!admin) throw new ApiError(500, 'PLAN_CHECK_FAILED', 'Não foi possível validar o plano.');

  const { data, error } = await admin
    .from('subscriptions')
    .select('plan_id, status, trial_ends_at, current_period_end')
    .eq('tenant_id', tenantId)
    .maybeSingle();

  if (error) {
    console.error(JSON.stringify({ level: 'ERROR', where: 'planoDoTenant', message: error.message }));
    throw new ApiError(500, 'PLAN_CHECK_FAILED', 'Não foi possível validar o plano.');
  }

  return calcularPlano(data as LinhaAssinatura | null);
}

export async function exigirRecurso(tenantId: string, recurso: Recurso) {
  const plano = await planoDoTenant(tenantId);

  if (!libera(plano, recurso)) {
    throw new ApiError(
      403,
      'PLAN_REQUIRED',
      `Recurso disponível no plano ${NOME_PLANO[RECURSOS[recurso].plano]}.`,
    );
  }
}

export async function exigirPlanoDaRota(metodo: string, caminho: string, tenantId: string) {
  if (metodo === 'GET' || metodo === 'HEAD' || metodo === 'OPTIONS') return;

  const regra = REGRAS_ESCRITA.find(
    (item) => caminho === item.prefixo || caminho.startsWith(item.prefixo + '/'),
  );

  if (regra) await exigirRecurso(tenantId, regra.recurso);
}

async function tenantPorSlug(slug: string): Promise<string | null> {
  const admin = adminClient();

  if (!admin) return null;

  const limpo = slug.toLowerCase();
  const { data: loja } = await admin.from('tenants').select('id').eq('slug', limpo).maybeSingle();

  if (loja) return (loja as { id: string }).id;

  const { data: catalogo } = await admin
    .from('catalog_settings')
    .select('tenant_id')
    .eq('public_slug', limpo)
    .maybeSingle();

  if (catalogo) return (catalogo as { tenant_id: string }).tenant_id;

  const { data: agenda } = await admin
    .from('agenda_settings')
    .select('tenant_id')
    .eq('public_slug', limpo)
    .maybeSingle();

  return agenda ? (agenda as { tenant_id: string }).tenant_id : null;
}

// Retorna true quando a loja não é encontrada, para o fluxo normal responder o erro de "não existe".
export async function recursoLiberadoPorSlug(slug: string, recurso: Recurso) {
  const tenantId = await tenantPorSlug(slug);

  if (!tenantId) return true;

  return libera(await planoDoTenant(tenantId), recurso);
}
