import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

const METODOS = ['dinheiro', 'pix', 'debito', 'credito'] as const;

export const checkoutSchema = z.object({
  appointmentId: z.string().uuid(),
  discount: z.number().min(0).max(1_000_000).default(0),
  payments: z
    .array(
      z.object({
        method: z.enum(METODOS),
        amount: z.number().positive().max(1_000_000),
      }),
    )
    .min(1)
    .max(4),
  idempotencyKey: z.string().min(8).max(120),
});

async function falha(onde: string, mensagem: string, error: { message: string }) {
  console.error(JSON.stringify({ level: 'ERROR', where: onde, message: error.message }));

  return new ApiError(500, 'CHECKOUT_FAILED', mensagem);
}

export async function checkoutAppointment(ctx: AuthContext, input: z.infer<typeof checkoutSchema>) {
  const { data: caixa } = await ctx.supabase
    .from('cash_sessions')
    .select('id')
    .eq('tenant_id', ctx.tenantId)
    .eq('status', 'open')
    .order('opened_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!caixa) {
    throw new ApiError(422, 'CASH_CLOSED', 'Abra o caixa antes de faturar o atendimento.');
  }

  const { data, error } = await ctx.supabase.rpc('checkout_appointment', {
    p_tenant_id: ctx.tenantId,
    p_appointment_id: input.appointmentId,
    p_cash_register_id: (caixa as { id: string }).id,
    p_discount: input.discount,
    p_payments: input.payments,
    p_idempotency_key: input.idempotencyKey,
  });

  if (error) {
    const mensagem = error.message ?? '';

    if (mensagem.includes('já foi faturado') || mensagem.includes('já foi concluído')) {
      throw new ApiError(409, 'ALREADY_BILLED', 'Este atendimento já foi faturado.');
    }

    if (mensagem.includes('Abra o caixa')) {
      throw new ApiError(422, 'CASH_CLOSED', 'Abra o caixa antes de faturar o atendimento.');
    }

    if (mensagem.includes('Desconto acima')) {
      throw new ApiError(422, 'DISCOUNT_LIMIT', 'Desconto acima do limite permitido.');
    }

    if (mensagem.includes('pagamentos') || mensagem.includes('forma de pagamento')) {
      throw new ApiError(422, 'PAYMENT_MISMATCH', 'A soma dos pagamentos precisa ser igual ao total.');
    }

    throw falha('checkoutAppointment', 'Não foi possível faturar o atendimento.', error);
  }

  return data as {
    sale_id: string;
    receipt_number: number;
    total: number;
    commission_total: number;
    repetido?: boolean;
  };
}
