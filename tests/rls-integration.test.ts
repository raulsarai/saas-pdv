import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const hasEnv = Boolean(url && anonKey);

const prestadorEmail = process.env.SUPABASE_TEST_PRESTADOR_EMAIL;
const prestadorPassword = process.env.SUPABASE_TEST_PRESTADOR_PASSWORD;
const outroProfissionalId = process.env.SUPABASE_TEST_OUTRO_PROFISSIONAL_ID;
const hasPrestadorEnv = Boolean(hasEnv && prestadorEmail && prestadorPassword && outroProfissionalId);

function validarBloqueioAnonimo(resultado: { data: unknown[] | null; error: { code?: string; message?: string } | null }) {
  if (resultado.error) {
    expect(resultado.error.code).toBe('42501');
    expect(resultado.data).toBeNull();
    return;
  }

  expect(resultado.error).toBeNull();
  expect(resultado.data).toEqual([]);
}

describe.skipIf(!hasEnv)('RLS integração (Supabase)', () => {
  it('bloqueia leitura anônima de tabelas sensíveis sem mascarar erro de rede', async () => {
    const anon = createClient(url!, anonKey!);

    const [vendas, agenda, comissoes] = await Promise.all([
      anon.from('sales').select('id').limit(1),
      anon.from('appointments').select('id').limit(1),
      anon.from('sale_commissions').select('id').limit(1),
    ]);

    validarBloqueioAnonimo(vendas);
    validarBloqueioAnonimo(agenda);
    validarBloqueioAnonimo(comissoes);
  });

  it.skipIf(!hasPrestadorEnv)('impede prestador restrito de ler agenda e comissões de outro profissional', async () => {
    const client = createClient(url!, anonKey!);
    const { error: authError } = await client.auth.signInWithPassword({
      email: prestadorEmail!,
      password: prestadorPassword!,
    });

    expect(authError).toBeNull();

    const [agendaOutro, comissoesOutro] = await Promise.all([
      client.from('appointments').select('id').eq('professional_id', outroProfissionalId!).limit(1),
      client.from('sale_commissions').select('id').eq('professional_id', outroProfissionalId!).limit(1),
    ]);

    expect(agendaOutro.error).toBeNull();
    expect(agendaOutro.data).toEqual([]);
    expect(comissoesOutro.error).toBeNull();
    expect(comissoesOutro.data).toEqual([]);
  });
});
