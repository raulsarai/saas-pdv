import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export const openSchema = z.object({
  openingAmount: z.number().min(0).max(1_000_000_000),
  note: z.string().trim().max(300).optional(),
});

export const movementSchema = z.object({
  registerId: z.string().uuid(),
  type: z.enum(['sangria', 'suprimento']),
  amount: z.number().positive().max(1_000_000_000),
  note: z.string().trim().max(300).optional(),
});

export const closeSchema = z.object({
  registerId: z.string().uuid(),
  closingAmount: z.number().min(0).max(1_000_000_000),
  note: z.string().trim().max(300).optional(),
});

type RegisterRow = {
  id: string;
  opened_at: string;
  opening_amount: number;
  status: string;
};

export async function getCash(ctx: AuthContext) {
  const { data: register, error } = await ctx.supabase
    .from('cash_sessions')
    .select('id, opened_at, opening_amount, status')
    .eq('tenant_id', ctx.tenantId)
    .eq('status', 'open')
    .maybeSingle();

  if (error) {
    throw new ApiError(500, 'CASH_READ_FAILED', 'Não foi possível ler o caixa.');
  }

  if (!register) {
    return { aberto: false, caixa: null, movimentos: [], resumo: null };
  }

  const caixa = register as RegisterRow;

  const { data: movimentos, error: movError } = await ctx.supabase
    .from('cash_session_movements')
    .select('id, type, amount, note, created_at')
    .eq('session_id', caixa.id)
    .order('created_at', { ascending: true });

  if (movError) {
    throw new ApiError(500, 'CASH_READ_FAILED', 'Não foi possível ler os movimentos do caixa.');
  }

  const { data: vendas } = await ctx.supabase
    .from('sales')
    .select('id, sale_payments(method, amount)')
    .eq('tenant_id', ctx.tenantId)
    .eq('cash_session_id', caixa.id)
    .eq('status', 'completed');

  const dinheiro = ((vendas ?? []) as { sale_payments: { method: string; amount: number }[] | null }[])
    .flatMap((venda) => venda.sale_payments ?? [])
    .filter((pagamento) => ['dinheiro', 'espécie', 'especie'].includes(pagamento.method.toLowerCase()))
    .reduce((soma, pagamento) => soma + Number(pagamento.amount), 0);

  const suprimentos = (movimentos ?? [])
    .filter((item) => item.type === 'suprimento')
    .reduce((soma, item) => soma + Number(item.amount), 0);
  const sangrias = (movimentos ?? [])
    .filter((item) => item.type === 'sangria')
    .reduce((soma, item) => soma + Number(item.amount), 0);

  const abertura = Number(caixa.opening_amount);

  return {
    aberto: true,
    caixa: {
      id: caixa.id,
      abertoEm: caixa.opened_at,
      valorAbertura: abertura,
    },
    movimentos: (movimentos ?? []).map((item) => ({
      id: item.id,
      tipo: item.type,
      valor: Number(item.amount),
      observacao: item.note ?? '',
      criadoEm: item.created_at,
    })),
    resumo: {
      abertura,
      suprimentos,
      sangrias,
      vendasDinheiro: dinheiro,
      esperado: abertura + suprimentos - sangrias + dinheiro,
    },
  };
}

export async function openCash(ctx: AuthContext, input: z.infer<typeof openSchema>) {
  const { data, error } = await ctx.supabase.rpc('open_cash_register', {
    p_tenant_id: ctx.tenantId,
    p_amount: input.openingAmount,
    p_note: input.note ?? '',
  });

  if (error) {
    if (error.message.includes('Já existe')) {
      throw new ApiError(409, 'CASH_ALREADY_OPEN', 'Já existe um caixa aberto.');
    }
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(403, 'FORBIDDEN', 'Sem permissão para abrir o caixa.');
    }
    throw new ApiError(400, 'CASH_OPEN_FAILED', error.message);
  }

  return data as string;
}

export async function addMovement(ctx: AuthContext, input: z.infer<typeof movementSchema>) {
  const { error } = await ctx.supabase.rpc('add_cash_movement', {
    p_tenant_id: ctx.tenantId,
    p_register_id: input.registerId,
    p_type: input.type,
    p_amount: input.amount,
    p_note: input.note ?? '',
  });

  if (error) {
    if (error.message.includes('fechado')) {
      throw new ApiError(409, 'CASH_CLOSED', 'O caixa já está fechado.');
    }
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(403, 'FORBIDDEN', 'Sem permissão para movimentar o caixa.');
    }
    throw new ApiError(400, 'CASH_MOVEMENT_FAILED', error.message);
  }
}

export async function closeCash(ctx: AuthContext, input: z.infer<typeof closeSchema>) {
  const { data, error } = await ctx.supabase.rpc('close_cash_register', {
    p_tenant_id: ctx.tenantId,
    p_register_id: input.registerId,
    p_closing_amount: input.closingAmount,
    p_note: input.note ?? '',
  });

  if (error) {
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(403, 'FORBIDDEN', 'Somente gerente ou proprietário fecha o caixa.');
    }
    if (error.message.includes('fechado')) {
      throw new ApiError(409, 'CASH_CLOSED', 'O caixa já está fechado.');
    }
    throw new ApiError(400, 'CASH_CLOSE_FAILED', error.message);
  }

  return data as { expectedAmount: number; closingAmount: number; difference: number };
}
