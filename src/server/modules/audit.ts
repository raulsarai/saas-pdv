import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

export const auditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

type AuditRow = {
  id: string;
  action: string;
  entity: string;
  entity_id: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
  user_email: string | null;
};

const rotulos: Record<string, string> = {
  'sale.cancel': 'Cancelou uma venda',
  'stock.adjust': 'Ajustou o estoque',
  'stock.loss': 'Baixa de perda no estoque',
  'customer.consent': 'Alterou o consentimento do cliente',
  'commission_rules.update': 'Atualizou as regras de comissão',
};

export async function getAuditLogs(ctx: AuthContext, limit: number) {
  const { data, error } = await ctx.supabase.rpc('list_audit_logs', {
    p_tenant_id: ctx.tenantId,
    p_limit: limit,
  });

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'getAuditLogs', message: error.message })
    );
    throw new ApiError(500, 'AUDIT_READ_FAILED', 'Não foi possível ler a auditoria.');
  }

  return {
    registros: ((data ?? []) as AuditRow[]).map((item) => ({
      id: item.id,
      acao: rotulos[item.action] ?? item.action,
      entidade: item.entity,
      entidadeId: item.entity_id,
      detalhes: item.payload ?? {},
      usuario: item.user_email ?? 'Sistema',
      criadoEm: item.created_at,
    })),
  };
}
