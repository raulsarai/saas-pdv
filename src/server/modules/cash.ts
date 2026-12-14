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
  counts: z
    .array(
      z.object({
        method: z.string().trim().min(1).max(40),
        amount: z.number().min(0).max(1_000_000_000),
      }),
    )
    .min(1)
    .max(20),
  note: z.string().trim().max(300).optional(),
});

export const historySchema = z.object({
  de: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

type RegisterRow = {
  id: string;
  opened_at: string;
  opening_amount: number;
  status: string;
};

type SaleCashRow = {
  id: string;
  status: 'completed' | 'canceled';
  total: number;
  is_courtesy: boolean | null;
  sale_payments: { method: string; amount: number }[] | null;
};

const CHAVES_DINHEIRO = ['dinheiro', 'espécie', 'especie'];
const SEM_CONFERENCIA = ['cashback'];

function chaveForma(metodo: string) {
  const chave = metodo.trim().toLowerCase();

  return CHAVES_DINHEIRO.includes(chave) ? 'dinheiro' : chave;
}

function rotuloForma(metodo: string) {
  return chaveForma(metodo) === 'dinheiro' ? 'Dinheiro' : metodo.trim();
}

const arredondar = (valor: number) => Math.round(valor * 100) / 100;

async function podeFecharCaixa(ctx: AuthContext) {
  if (ctx.role !== 'cashier') return true;

  const { data } = await ctx.supabase
    .from('store_settings')
    .select('app_config')
    .eq('tenant_id', ctx.tenantId)
    .maybeSingle();

  const config = (data as { app_config?: { comercial?: { funcionarioPodeFecharCaixa?: unknown } } } | null)?.app_config;
  const regra = config?.comercial?.funcionarioPodeFecharCaixa;

  return typeof regra === 'boolean' ? regra : true;
}

export async function getCash(ctx: AuthContext) {
  const podeFechar = await podeFecharCaixa(ctx);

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
    return { aberto: false, caixa: null, movimentos: [], resumo: null, porForma: [], podeFechar };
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
    .select('id, status, total, is_courtesy, sale_payments(method, amount)')
    .eq('tenant_id', ctx.tenantId)
    .eq('cash_session_id', caixa.id)
    .in('status', ['completed', 'canceled']);

  const linhas = (vendas ?? []) as unknown as SaleCashRow[];
  const concluidas = linhas.filter((venda) => venda.status === 'completed' && !venda.is_courtesy);
  const canceladas = linhas.filter((venda) => venda.status === 'canceled' && !venda.is_courtesy);

  const formas = new Map<string, { chave: string; rotulo: string; vendido: number; vendas: Set<string> }>();

  concluidas.forEach((venda) => {
    (venda.sale_payments ?? []).forEach((pagamento) => {
      const chave = chaveForma(pagamento.method);
      const atual = formas.get(chave) ?? {
        chave,
        rotulo: rotuloForma(pagamento.method),
        vendido: 0,
        vendas: new Set<string>(),
      };

      atual.vendido += Number(pagamento.amount);
      atual.vendas.add(venda.id);
      formas.set(chave, atual);
    });
  });

  if (!formas.has('dinheiro')) {
    formas.set('dinheiro', { chave: 'dinheiro', rotulo: 'Dinheiro', vendido: 0, vendas: new Set<string>() });
  }

  const suprimentos = (movimentos ?? [])
    .filter((item) => item.type === 'suprimento')
    .reduce((soma, item) => soma + Number(item.amount), 0);
  const sangrias = (movimentos ?? [])
    .filter((item) => item.type === 'sangria')
    .reduce((soma, item) => soma + Number(item.amount), 0);

  const abertura = Number(caixa.opening_amount);
  const dinheiro = formas.get('dinheiro')?.vendido ?? 0;

  const porForma = Array.from(formas.values())
    .map((forma) => ({
      chave: forma.chave,
      rotulo: forma.rotulo,
      vendido: arredondar(forma.vendido),
      esperado: arredondar(
        forma.vendido + (forma.chave === 'dinheiro' ? abertura + suprimentos - sangrias : 0),
      ),
      vendas: forma.vendas.size,
      conferir: !SEM_CONFERENCIA.includes(forma.chave),
    }))
    .sort((a, b) => Number(b.chave === 'dinheiro') - Number(a.chave === 'dinheiro') || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));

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
      vendasQtd: concluidas.length,
      vendasTotal: arredondar(concluidas.reduce((soma, venda) => soma + Number(venda.total), 0)),
      canceladasQtd: canceladas.length,
      canceladasValor: arredondar(canceladas.reduce((soma, venda) => soma + Number(venda.total), 0)),
    },
    porForma,
    podeFechar,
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

export type CloseResult = {
  expectedAmount: number;
  closingAmount: number;
  difference: number;
  totalDifference: number;
  methods: {
    method: string;
    expected: number;
    counted: number;
    difference: number;
    isCash: boolean;
    salesCount: number;
  }[];
};

export async function closeCash(ctx: AuthContext, input: z.infer<typeof closeSchema>) {
  const { data, error } = await ctx.supabase.rpc('close_cash_register_v2', {
    p_tenant_id: ctx.tenantId,
    p_register_id: input.registerId,
    p_counts: input.counts.map((item) => ({ method: item.method, amount: item.amount })),
    p_note: input.note ?? '',
  });

  if (error) {
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(403, 'FORBIDDEN', 'Seu perfil não pode fechar o caixa. O proprietário controla essa permissão nas configurações.');
    }
    if (error.message.includes('fechado')) {
      throw new ApiError(409, 'CASH_CLOSED', 'O caixa já está fechado.');
    }
    if (error.message.includes('justificativa')) {
      throw new ApiError(422, 'JUSTIFICATION_REQUIRED', 'Informe a justificativa da diferença.');
    }
    if (error.message.includes('Informe o valor contado')) {
      throw new ApiError(422, 'COUNT_REQUIRED', error.message);
    }
    throw new ApiError(400, 'CASH_CLOSE_FAILED', error.message);
  }

  return data as CloseResult;
}

type HistoryRow = {
  id: string;
  opened_at: string;
  closed_at: string;
  opening_amount: number;
  closing_amount: number | null;
  expected_amount: number | null;
  difference: number | null;
  total_difference: number | null;
  notes: string | null;
  cash_session_counts:
    | {
        method: string;
        is_cash: boolean;
        expected_amount: number;
        counted_amount: number;
        difference: number;
        sales_count: number;
      }[]
    | null;
  cash_session_movements: { type: string; amount: number }[] | null;
};

export async function getCashHistory(ctx: AuthContext, input: z.infer<typeof historySchema>) {
  const { data, error } = await ctx.supabase
    .from('cash_sessions')
    .select(
      'id, opened_at, closed_at, opening_amount, closing_amount, expected_amount, difference, total_difference, notes, cash_session_counts(method, is_cash, expected_amount, counted_amount, difference, sales_count), cash_session_movements(type, amount)',
    )
    .eq('tenant_id', ctx.tenantId)
    .eq('status', 'closed')
    .gte('closed_at', `${input.de}T00:00:00-03:00`)
    .lte('closed_at', `${input.ate}T23:59:59.999-03:00`)
    .order('closed_at', { ascending: false })
    .limit(200);

  if (error) {
    throw new ApiError(500, 'CASH_HISTORY_FAILED', 'Não foi possível ler os fechamentos.');
  }

  return ((data ?? []) as unknown as HistoryRow[]).map((sessao) => {
    const movimentos = sessao.cash_session_movements ?? [];
    const somar = (tipo: string) =>
      movimentos.filter((item) => item.type === tipo).reduce((soma, item) => soma + Number(item.amount), 0);

    return {
      id: sessao.id,
      abertoEm: sessao.opened_at,
      fechadoEm: sessao.closed_at,
      abertura: Number(sessao.opening_amount),
      suprimentos: somar('suprimento'),
      sangrias: somar('sangria'),
      esperado: sessao.expected_amount === null ? null : Number(sessao.expected_amount),
      contado: sessao.closing_amount === null ? null : Number(sessao.closing_amount),
      diferenca: Number(sessao.difference ?? 0),
      diferencaTotal: Number(sessao.total_difference ?? sessao.difference ?? 0),
      observacao: sessao.notes ?? '',
      formas: (sessao.cash_session_counts ?? []).map((forma) => ({
        forma: forma.method,
        dinheiro: forma.is_cash,
        esperado: Number(forma.expected_amount),
        contado: Number(forma.counted_amount),
        diferenca: Number(forma.difference),
        vendas: Number(forma.sales_count),
      })),
    };
  });
}
