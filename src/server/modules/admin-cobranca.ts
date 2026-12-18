import { ApiError } from '@/server/http/api-error';
import { adminClient } from '@/server/supabase-admin';
import { AsaasError } from '@/server/asaas';
import { atualizarValorAssinatura } from '@/server/asaas-extra';

// Alterações de plano e desconto feitas pela administração da plataforma.
// Sempre mexe primeiro no Asaas: se ele recusar, o banco não muda.

const VALOR_MINIMO = 5;

type Ciclo = 'MONTHLY' | 'YEARLY';
type Forma = 'PIX' | 'CREDIT_CARD';

type Linha = {
  plan_id: string;
  status: string;
  cycle: Ciclo;
  payment_method: Forma | null;
  gateway_subscription_id: string | null;
  desconto_pct: number | null;
  desconto_ate: string | null;
};

type Preco = {
  tipo: 'assinatura_mensal' | 'assinatura_mensal_fidelidade' | 'cobranca_unica';
  valor_cobranca: number;
  valor_lista_mensal: number;
  desconto_mensal: number;
};

type Quem = { userId: string; requestId?: string } | null;

function cliente() {
  const admin = adminClient();

  if (!admin) throw new ApiError(500, 'ADMIN_CLIENT_MISSING', 'Chave de serviço ausente.');

  return admin;
}

function descontoAtivo(linha: Linha) {
  const pct = Number(linha.desconto_pct ?? 0);

  if (pct <= 0) return 0;
  if (linha.desconto_ate && new Date(linha.desconto_ate).getTime() <= Date.now()) return 0;

  return pct;
}

function comDesconto(valor: number, pct: number) {
  return Math.round(valor * (100 - pct)) / 100;
}

async function carregar(tenantId: string): Promise<Linha> {
  const { data, error } = await cliente()
    .from('subscriptions')
    .select('plan_id, status, cycle, payment_method, gateway_subscription_id, desconto_pct, desconto_ate')
    .eq('tenant_id', tenantId)
    .maybeSingle();

  if (error || !data) throw new ApiError(404, 'SUBSCRIPTION_NOT_FOUND', 'Loja sem assinatura.');

  return data as Linha;
}

async function preco(plano: string, ciclo: Ciclo, forma: Forma | null): Promise<Preco> {
  const { data, error } = await cliente().rpc('calcular_preco_plano', {
    p_plano: plano,
    p_ciclo: ciclo,
    p_forma: forma ?? 'PIX',
  });

  if (error || !data) throw new ApiError(404, 'PLAN_NOT_FOUND', 'Plano não encontrado.');

  return data as Preco;
}

async function sincronizarAsaas(linha: Linha, valor: number) {
  if (!linha.gateway_subscription_id) return;
  if (linha.status !== 'active' && linha.status !== 'past_due') return;

  try {
    await atualizarValorAssinatura(linha.gateway_subscription_id, valor);
  } catch (erro) {
    if (erro instanceof AsaasError) {
      throw new ApiError(502, 'ASAAS_FAILED', 'O Asaas recusou a alteração: ' + erro.message);
    }

    throw erro;
  }
}

async function registrar(quem: Quem, tenantId: string, acao: string, detalhes: Record<string, unknown>) {
  const { error } = await cliente().from('admin_audit').insert({
    admin_user_id: quem?.userId ?? null,
    tenant_id: tenantId,
    action: acao,
    details: detalhes,
  });

  if (error) {
    console.error(JSON.stringify({ level: 'ERROR', where: 'admin-cobranca.registrar', message: error.message }));
  }
}

function exigirValorMinimo(valor: number) {
  if (valor < VALOR_MINIMO) {
    throw new ApiError(422, 'VALUE_TOO_LOW', 'O valor final ficaria abaixo de R$ 5,00. Use um desconto menor.');
  }
}

export async function alterarPlano(quem: Quem, tenantId: string, plano: string) {
  const linha = await carregar(tenantId);

  if (linha.plan_id === plano) {
    throw new ApiError(422, 'SAME_PLAN', 'A loja já está neste plano.');
  }

  const novo = await preco(plano, linha.cycle, linha.payment_method);
  const valor = comDesconto(Number(novo.valor_cobranca), descontoAtivo(linha));

  exigirValorMinimo(valor);

  if (novo.tipo !== 'cobranca_unica') await sincronizarAsaas(linha, valor);

  const { error } = await cliente()
    .from('subscriptions')
    .update({
      plan_id: plano,
      pending_plan_id: null,
      list_monthly_amount: novo.valor_lista_mensal,
      commitment_discount_monthly: linha.cycle === 'YEARLY' ? novo.desconto_mensal : 0,
      updated_at: new Date().toISOString(),
    })
    .eq('tenant_id', tenantId);

  if (error) throw new ApiError(500, 'ADMIN_SAVE_FAILED', 'Não foi possível salvar a alteração.');

  await registrar(quem, tenantId, 'alterar_plano', { de: linha.plan_id, para: plano, valor });

  return { plano, valor };
}

export async function aplicarDesconto(
  quem: Quem,
  tenantId: string,
  pct: number,
  meses: number | null,
  motivo: string
) {
  const linha = await carregar(tenantId);
  const base = await preco(linha.plan_id, linha.cycle, linha.payment_method);
  const valor = comDesconto(Number(base.valor_cobranca), pct);

  exigirValorMinimo(valor);

  if (base.tipo !== 'cobranca_unica') await sincronizarAsaas(linha, valor);

  const ate = meses ? new Date(new Date().setMonth(new Date().getMonth() + meses)).toISOString() : null;

  const { error } = await cliente()
    .from('subscriptions')
    .update({
      desconto_pct: pct,
      desconto_ate: ate,
      desconto_motivo: motivo,
      desconto_cupom_id: null,
      updated_at: new Date().toISOString(),
    })
    .eq('tenant_id', tenantId);

  if (error) throw new ApiError(500, 'ADMIN_SAVE_FAILED', 'Não foi possível salvar o desconto.');

  await registrar(quem, tenantId, 'aplicar_desconto', { pct, meses, motivo, valor });

  return { pct, valor, ate };
}

export async function removerDesconto(quem: Quem, tenantId: string) {
  const linha = await carregar(tenantId);
  const base = await preco(linha.plan_id, linha.cycle, linha.payment_method);

  if (base.tipo !== 'cobranca_unica') await sincronizarAsaas(linha, Number(base.valor_cobranca));

  const { error } = await cliente()
    .from('subscriptions')
    .update({
      desconto_pct: null,
      desconto_ate: null,
      desconto_motivo: null,
      desconto_cupom_id: null,
      updated_at: new Date().toISOString(),
    })
    .eq('tenant_id', tenantId);

  if (error) throw new ApiError(500, 'ADMIN_SAVE_FAILED', 'Não foi possível remover o desconto.');

  await registrar(quem, tenantId, quem ? 'remover_desconto' : 'desconto_expirado', {
    valor: Number(base.valor_cobranca),
  });
}

// Chamado pelo cron: devolve o valor cheio às lojas cujo desconto venceu.
export async function encerrarDescontosVencidos() {
  const admin = cliente();
  const { data, error } = await admin.rpc('billing_descontos_vencidos');

  if (error) throw new Error(error.message);

  const lista = (data ?? []) as { tenant_id: string }[];
  let ok = 0;
  const falhas: string[] = [];

  for (const item of lista) {
    try {
      await removerDesconto(null, item.tenant_id);
      ok += 1;
    } catch (erro) {
      falhas.push(item.tenant_id + ': ' + (erro instanceof Error ? erro.message : 'falha'));
    }
  }

  return { encerrados: ok, falhas };
}
