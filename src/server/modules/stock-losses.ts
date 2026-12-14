import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export const motivosPerda = ['quebra', 'validade', 'avaria', 'extravio', 'defeito', 'outro'] as const;

export const lossSchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.number().int().min(1).max(1_000_000),
  reason: z.enum(motivosPerda),
  notes: z.string().trim().max(300).nullable().optional(),
  label: z.string().trim().max(160).nullable().optional(),
});

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.');

export const lossQuerySchema = z.object({
  de: data.optional(),
  ate: data.optional(),
});

type LossRow = {
  id: string;
  variant_id: string | null;
  product_id: string | null;
  product_name: string;
  sku: string | null;
  variant_label: string | null;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  reason: string;
  notes: string | null;
  created_by_email: string | null;
  created_by_role: string | null;
  created_at: string;
};

const LIMITE = 2000;

export async function registerStockLoss(ctx: AuthContext, input: z.infer<typeof lossSchema>) {
  const { data: id, error } = await ctx.supabase.rpc('register_stock_loss', {
    p_tenant_id: ctx.tenantId,
    p_variant_id: input.variantId,
    p_quantity: input.quantity,
    p_reason: input.reason,
    p_notes: input.notes ?? null,
    p_label: input.label ?? null,
  });

  if (error) {
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Seu perfil não pode registrar perdas. O proprietário controla essa permissão nas configurações.',
      );
    }

    if (
      error.message.includes('Estoque insuficiente') ||
      error.message.includes('Informe') ||
      error.message.includes('Descreva') ||
      error.message.includes('inválido') ||
      error.message.includes('não encontrada')
    ) {
      throw new ApiError(422, 'LOSS_REJECTED', error.message);
    }

    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'registerStockLoss', message: error.message }),
    );
    throw new ApiError(400, 'LOSS_FAILED', 'Não foi possível registrar a perda.');
  }

  return { id: id as string };
}

export async function listStockLosses(ctx: AuthContext, input: { de?: string; ate?: string }) {
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const ate = input.ate ?? hoje;
  const de = input.de ?? new Date(Date.now() - 90 * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

  const inicio = new Date(`${de}T00:00:00-03:00`);
  const fim = new Date(`${ate}T23:59:59.999-03:00`);

  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime()) || inicio > fim) {
    throw new ApiError(400, 'INVALID_RANGE', 'Período inválido.');
  }

  const { data: linhas, error } = await ctx.supabase
    .from('stock_losses')
    .select(
      'id, variant_id, product_id, product_name, sku, variant_label, quantity, unit_cost, total_cost, reason, notes, created_by_email, created_by_role, created_at',
    )
    .eq('tenant_id', ctx.tenantId)
    .gte('created_at', inicio.toISOString())
    .lte('created_at', fim.toISOString())
    .order('created_at', { ascending: false })
    .limit(LIMITE);

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'listStockLosses', message: error.message }),
    );
    throw new ApiError(500, 'LOSS_READ_FAILED', 'Não foi possível ler as perdas.');
  }

  const perdas = ((linhas ?? []) as LossRow[]).map((item) => ({
    id: item.id,
    produto: item.product_name,
    sku: item.sku ?? '',
    variacao: item.variant_label ?? '',
    quantidade: Number(item.quantity),
    custoUnitario: Number(item.unit_cost),
    custoTotal: Number(item.total_cost),
    motivo: item.reason,
    observacao: item.notes ?? '',
    usuario: item.created_by_email ?? 'Sistema',
    papel: item.created_by_role ?? '',
    criadoEm: item.created_at,
  }));

  return { periodo: { de, ate }, truncado: perdas.length >= LIMITE, perdas };
}
