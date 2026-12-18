import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { supabaseAdmin } from '@/server/admin';
import {
  AsaasError,
  buscarClientePorDocumento,
  criarCliente,
  listarCobrancasDaAssinatura,
} from '@/server/asaas';
import { criarAssinaturaMensal, criarCobrancaPix } from '@/server/asaas-extra';

export const checkoutSchema = z.object({
  planoId: z.enum(['essencial', 'pro', 'scale']),
  ciclo: z.enum(['MONTHLY', 'YEARLY']).default('MONTHLY'),
  formaPagamento: z.enum(['PIX', 'CREDIT_CARD']).default('PIX'),
  nome: z.string().trim().min(3, 'Informe o nome completo.').max(120),
  cpfCnpj: z.string().trim().min(11, 'CPF ou CNPJ incompleto.').max(18),
  email: z.string().trim().email('E-mail inválido.').optional().or(z.literal('')),
  aceiteFidelidade: z.boolean().optional(),
  cupom: z.string().trim().max(40).optional().or(z.literal('')),
});

type Preco = {
  tipo: 'assinatura_mensal' | 'assinatura_mensal_fidelidade' | 'cobranca_unica';
  valor_cobranca: number;
  valor_lista_mensal: number;
  desconto_mensal: number;
  meses: number | null;
  total_periodo: number;
};

export async function iniciarCheckout(ctx: AuthContext, entrada: z.infer<typeof checkoutSchema>) {
  if (ctx.role !== 'owner') {
    throw new ApiError(403, 'FORBIDDEN', 'Somente o proprietário contrata o plano.');
  }

  const comFidelidade = entrada.ciclo === 'YEARLY' && entrada.formaPagamento === 'CREDIT_CARD';

  if (comFidelidade && entrada.aceiteFidelidade !== true) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Aceite as condições da fidelidade de 12 meses para continuar.');
  }

  const { data: precoBruto, error: precoError } = await ctx.supabase.rpc('calcular_preco_plano', {
    p_plano: entrada.planoId,
    p_ciclo: entrada.ciclo,
    p_forma: entrada.formaPagamento,
  });

  if (precoError || !precoBruto) {
    throw new ApiError(404, 'PLAN_NOT_FOUND', 'Plano não encontrado.');
  }

  const preco = precoBruto as Preco;
  const valorBase = Number(preco.valor_cobranca);
  let valor = valorBase;
  let descontoPct = 0;
  let cupomCodigo: string | null = null;
  const documento = entrada.cpfCnpj.replace(/\D/g, '');
  const rotuloPlano = entrada.planoId.charAt(0).toUpperCase() + entrada.planoId.slice(1);

  try {
    const admin = supabaseAdmin();
    let clienteId: string;

    if (entrada.cupom) {
      const { data: cupomData, error: cupomErro } = await admin.rpc('cupom_validar', {
        p_codigo: entrada.cupom,
        p_tenant_id: ctx.tenantId,
      });

      if (cupomErro || !cupomData) {
        throw new ApiError(422, 'COUPON_INVALID', cupomErro?.message ?? 'Cupom inválido.');
      }

      descontoPct = Number((cupomData as { pct: number }).pct);
      cupomCodigo = (cupomData as { codigo: string }).codigo;
    } else {
      const { data: atual } = await admin
        .from('subscriptions')
        .select('desconto_pct, desconto_ate')
        .eq('tenant_id', ctx.tenantId)
        .maybeSingle();

      const pctAtual = Number((atual as { desconto_pct: number | null } | null)?.desconto_pct ?? 0);
      const ateAtual = (atual as { desconto_ate: string | null } | null)?.desconto_ate ?? null;

      if (pctAtual > 0 && (!ateAtual || new Date(ateAtual).getTime() > Date.now())) descontoPct = pctAtual;
    }

    valor = Math.round(valorBase * (100 - descontoPct)) / 100;

    if (valor < 5) {
      throw new ApiError(422, 'VALUE_TOO_LOW', 'O valor final ficaria abaixo de R$ 5,00.');
    }

    const { data: vinculo } = await admin
      .from('billing_customers')
      .select('asaas_customer_id')
      .eq('tenant_id', ctx.tenantId)
      .maybeSingle();

    if (vinculo?.asaas_customer_id) {
      clienteId = vinculo.asaas_customer_id;
    } else {
      const existente = await buscarClientePorDocumento(documento);
      const cliente =
        existente ??
        (await criarCliente({ nome: entrada.nome, cpfCnpj: documento, email: entrada.email || undefined }));

      clienteId = cliente.id;

      const { error: salvarError } = await admin.from('billing_customers').upsert({
        tenant_id: ctx.tenantId,
        asaas_customer_id: cliente.id,
        cpf_cnpj: documento,
        nome: entrada.nome,
      });

      if (salvarError) {
        console.error(
          JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'checkout.customer', message: salvarError.message })
        );
      }
    }

    const hoje = new Date().toISOString().slice(0, 10);
    const descricao = `LumosPDV · Plano ${rotuloPlano}${entrada.ciclo === 'YEARLY' ? ' (anual)' : ''}`;

    let gatewayAssinaturaId: string | null = null;
    let linkPagamento: string | null = null;
    let vencimento = hoje;

    if (preco.tipo === 'cobranca_unica') {
      const cobranca = await criarCobrancaPix({
        customer: clienteId,
        valor,
        vencimento: hoje,
        descricao,
        referenciaExterna: ctx.tenantId,
      });

      linkPagamento = cobranca.invoiceUrl ?? null;
      vencimento = cobranca.dueDate ?? hoje;
    } else {
      const assinatura = await criarAssinaturaMensal({
        customer: clienteId,
        valor,
        tipoCobranca: entrada.formaPagamento,
        descricao,
        referenciaExterna: ctx.tenantId,
        vencimento: hoje,
        maxPagamentos: preco.tipo === 'assinatura_mensal_fidelidade' ? 12 : undefined,
      });

      gatewayAssinaturaId = assinatura.id;

      const cobrancas = await listarCobrancasDaAssinatura(assinatura.id);
      const primeira = cobrancas[0] ?? null;

      linkPagamento = primeira?.invoiceUrl ?? null;
      vencimento = primeira?.dueDate ?? hoje;
    }

    const fimFidelidade = new Date();

    fimFidelidade.setUTCMonth(fimFidelidade.getUTCMonth() + 12);

    const { data: atualizadas, error: atualizarError } = await admin
      .from('subscriptions')
      .update({
        gateway: 'asaas',
        gateway_customer_id: clienteId,
        gateway_subscription_id: gatewayAssinaturaId,
        pending_plan_id: entrada.planoId,
        cycle: entrada.ciclo,
        payment_method: entrada.formaPagamento,
        list_monthly_amount: preco.valor_lista_mensal,
        commitment_discount_monthly: entrada.ciclo === 'YEARLY' ? preco.desconto_mensal : 0,
        commitment_ends_at: comFidelidade ? fimFidelidade.toISOString() : null,
        cancel_at_period_end: false,
        canceled_at: null,
        cancel_reason: null,
        updated_at: new Date().toISOString(),
      })
      .eq('tenant_id', ctx.tenantId)
      .select('tenant_id');

    if (atualizarError || !atualizadas?.length) {
      throw new ApiError(500, 'CHECKOUT_SAVE_FAILED', 'Cobrança criada, mas não foi possível registrar no sistema.');
    }

    if (cupomCodigo) {
      const { error: resgateErro } = await admin.rpc('cupom_resgatar', {
        p_codigo: cupomCodigo,
        p_tenant_id: ctx.tenantId,
      });

      if (resgateErro) {
        console.error(
          JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'checkout.cupom', message: resgateErro.message })
        );
      }
    }

    return {
      desconto: descontoPct,
      assinaturaId: gatewayAssinaturaId,
      tipo: preco.tipo,
      valor,
      vencimento,
      linkPagamento,
    };
  } catch (erro) {
    if (erro instanceof ApiError) throw erro;

    if (erro instanceof AsaasError) {
      console.error(
        JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'checkout.asaas', message: erro.message })
      );
      throw new ApiError(502, 'ASAAS_FAILED', erro.message);
    }

    throw erro;
  }
}
