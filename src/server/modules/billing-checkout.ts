import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { supabaseAdmin } from '@/server/admin';
import {
  AsaasError,
  buscarClientePorDocumento,
  criarAssinatura,
  criarCliente,
  listarCobrancasDaAssinatura,
} from '@/server/asaas';

export const checkoutSchema = z.object({
  planoId: z.enum(['essencial', 'pro', 'scale']),
  ciclo: z.enum(['MONTHLY', 'YEARLY']).default('MONTHLY'),
  formaPagamento: z.enum(['PIX', 'BOLETO']).default('PIX'),
  nome: z.string().trim().min(3, 'Informe o nome completo.').max(120),
  cpfCnpj: z.string().trim().min(11, 'CPF ou CNPJ incompleto.').max(18),
  email: z.string().trim().email('E-mail inválido.').optional().or(z.literal('')),
});

export async function iniciarCheckout(ctx: AuthContext, entrada: z.infer<typeof checkoutSchema>) {
  if (ctx.role !== 'owner') {
    throw new ApiError(403, 'FORBIDDEN', 'Somente o proprietário contrata o plano.');
  }

  const { data: plano, error: planoError } = await ctx.supabase
    .from('plans')
    .select('id, nome, preco_mensal, preco_anual_mensal')
    .eq('id', entrada.planoId)
    .single();

  if (planoError || !plano) {
    throw new ApiError(404, 'PLAN_NOT_FOUND', 'Plano não encontrado.');
  }

  const valor =
    entrada.ciclo === 'YEARLY'
      ? Number(plano.preco_anual_mensal) * 12
      : Number(plano.preco_mensal);

  const documento = entrada.cpfCnpj.replace(/\D/g, '');

  try {
    let clienteId: string;

    const admin = supabaseAdmin();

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
        (await criarCliente({
          nome: entrada.nome,
          cpfCnpj: documento,
          email: entrada.email || undefined,
        }));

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

    const assinatura = await criarAssinatura({
      customer: clienteId,
      valor,
      ciclo: entrada.ciclo,
      tipoCobranca: entrada.formaPagamento,
      descricao: 'LumosPDV · Plano ' + plano.nome + (entrada.ciclo === 'YEARLY' ? ' (anual)' : ''),
      referenciaExterna: ctx.tenantId,
      vencimento: hoje,
    });

    const cobrancas = await listarCobrancasDaAssinatura(assinatura.id);
    const primeira = cobrancas[0] ?? null;

    const { data: atualizadas, error: atualizarError } = await admin
      .from('subscriptions')
      .update({
        gateway: 'asaas',
        gateway_customer_id: clienteId,
        gateway_subscription_id: assinatura.id,
        pending_plan_id: plano.id,
        cycle: entrada.ciclo,
        updated_at: new Date().toISOString(),
      })
      .eq('tenant_id', ctx.tenantId)
      .select('tenant_id');

    if (atualizarError || !atualizadas?.length) {
      throw new ApiError(500, 'CHECKOUT_SAVE_FAILED', 'Assinatura criada, mas não foi possível registrar no sistema.');
    }

    return {
      assinaturaId: assinatura.id,
      valor,
      vencimento: primeira?.dueDate ?? hoje,
      linkPagamento: primeira?.invoiceUrl ?? primeira?.bankSlipUrl ?? null,
      status: assinatura.status,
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
