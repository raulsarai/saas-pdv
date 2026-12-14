import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const hasEnv = Boolean(url && anonKey);

describe.skipIf(!hasEnv)('RLS integração (Supabase)', () => {
  it('bloqueia leitura anônima de tabelas sensíveis multi-tenant', async () => {
    const anon = createClient(url!, anonKey!);

    const [vendas, agenda, comissoes] = await Promise.all([
      anon.from('sales').select('id').limit(1),
      anon.from('appointments').select('id').limit(1),
      anon.from('sale_commissions').select('id').limit(1),
    ]);

    expect(vendas.data ?? []).toHaveLength(0);
    expect(agenda.data ?? []).toHaveLength(0);
    expect(comissoes.data ?? []).toHaveLength(0);
  });
});
