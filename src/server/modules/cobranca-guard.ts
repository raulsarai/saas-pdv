import { ApiError } from '@/server/http/api-error';
import { adminClient } from '@/server/supabase-admin';

// Bloqueio gradual por inadimplência. A regra de estágios mora no banco (estagio_cobranca):
//   aviso     até 7 dias de atraso: tudo funciona
//   restrito  8 a 15 dias: configurações e relatórios bloqueados; PDV segue vendendo
//   bloqueado 16 dias ou mais: só a tela de assinatura

export type Estagio = 'ok' | 'aviso' | 'restrito' | 'bloqueado';

type Resultado = { estagio: Estagio; dias_atraso: number };

const SEMPRE_LIBERADAS = ['/api/v1/billing', '/api/v1/auth', '/api/v1/me', '/api/v1/health'];
const RELATORIOS = ['/api/v1/reports'];
const CONFIGURACOES = [
  '/api/v1/settings',
  '/api/v1/team',
  '/api/v1/catalogo/settings',
  '/api/v1/agenda/settings',
  '/api/v1/products/import',
];

const DIAS_ATE_BLOQUEIO = 16;
const VALIDADE_MS = 20_000;

const cache = new Map<string, { em: number; valor: Resultado }>();

function comecaCom(caminho: string, bases: string[]) {
  return bases.some((base) => caminho === base || caminho.startsWith(base + '/'));
}

export async function estagioDoTenant(tenantId: string): Promise<Resultado> {
  const guardado = cache.get(tenantId);

  if (guardado && Date.now() - guardado.em < VALIDADE_MS) return guardado.valor;

  const admin = adminClient();

  // Falha de infraestrutura não pode derrubar quem está pagando: libera e registra.
  if (!admin) return { estagio: 'ok', dias_atraso: 0 };

  const { data, error } = await admin.rpc('estagio_cobranca', { p_tenant_id: tenantId });

  if (error || !data) {
    console.error(JSON.stringify({ level: 'ERROR', where: 'estagioDoTenant', message: error?.message ?? 'sem retorno' }));
    return { estagio: 'ok', dias_atraso: 0 };
  }

  const valor = data as Resultado;

  cache.set(tenantId, { em: Date.now(), valor });

  return valor;
}

export async function exigirEstagioDaRota(metodo: string, caminho: string, tenantId: string) {
  if (metodo === 'OPTIONS' || metodo === 'HEAD') return;
  if (comecaCom(caminho, SEMPRE_LIBERADAS)) return;

  const { estagio, dias_atraso } = await estagioDoTenant(tenantId);

  if (estagio === 'ok' || estagio === 'aviso') return;

  if (estagio === 'bloqueado') {
    throw new ApiError(403, 'SUBSCRIPTION_BLOCKED', 'Assinatura vencida. Regularize para voltar a usar o sistema.');
  }

  const bloqueiaRelatorio = comecaCom(caminho, RELATORIOS);
  const bloqueiaConfiguracao = metodo !== 'GET' && comecaCom(caminho, CONFIGURACOES);

  if (bloqueiaRelatorio || bloqueiaConfiguracao) {
    const restantes = Math.max(0, DIAS_ATE_BLOQUEIO - dias_atraso);

    throw new ApiError(
      403,
      'SUBSCRIPTION_RESTRICTED',
      `Assinatura em atraso: configurações e relatórios estão bloqueados. Regularize em até ${restantes} dia(s) para evitar o bloqueio total.`
    );
  }
}
