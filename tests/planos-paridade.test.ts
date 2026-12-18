import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { LIMITES, ORDEM, RECURSOS, libera } from '@/app/lib/planos';

const url = process.env.SUPABASE_TEST_URL;
const serviceKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const temBanco = Boolean(url && serviceKey);

describe('Matriz de planos (local)', () => {
  it('todo recurso tem plano válido e nome preenchido', () => {
    for (const [chave, dados] of Object.entries(RECURSOS)) {
      expect(ORDEM).toContain(dados.plano);
      expect(dados.nome.trim().length).toBeGreaterThan(2);
      expect(chave).toMatch(/^[a-z]+\.[a-z_]+$/);
    }
  });

  it('a liberação sobe junto com o plano', () => {
    for (const recurso of Object.keys(RECURSOS) as (keyof typeof RECURSOS)[]) {
      const minimo = RECURSOS[recurso].plano;

      expect(libera(minimo, recurso)).toBe(true);

      for (const plano of ORDEM) {
        const esperado = ORDEM.indexOf(plano) >= ORDEM.indexOf(minimo);
        expect(libera(plano, recurso)).toBe(esperado);
      }
    }
  });

  it('limites numéricos são coerentes', () => {
    expect(LIMITES.produtos.essencial).toBeLessThan(LIMITES.produtos.pro);
    expect(LIMITES.produtos.scale).toBeNull();
    expect(LIMITES.fotosPorProduto.essencial).toBeLessThan(LIMITES.fotosPorProduto.pro);
    expect(LIMITES.fotosPorProduto.pro).toBeLessThan(LIMITES.fotosPorProduto.scale);
    expect(LIMITES.clientes.scale).toBeNull();
  });
});

describe.skipIf(!temBanco)('Paridade com o banco', () => {
  it('plano_recursos do banco é igual a planos.ts', async () => {
    const admin = createClient(url!, serviceKey!, { auth: { persistSession: false } });

    const { data, error } = await admin.from('plano_recursos').select('recurso, plano_minimo');

    expect(error).toBeNull();

    const banco = new Map((data ?? []).map((linha) => [linha.recurso as string, linha.plano_minimo as string]));
    const codigo = new Map(Object.entries(RECURSOS).map(([chave, dados]) => [chave, dados.plano]));

    const faltandoNoBanco = [...codigo.keys()].filter((chave) => !banco.has(chave));
    const sobrandoNoBanco = [...banco.keys()].filter((chave) => !codigo.has(chave));
    const divergentes = [...codigo.entries()]
      .filter(([chave, plano]) => banco.has(chave) && banco.get(chave) !== plano)
      .map(([chave, plano]) => `${chave}: código=${plano} banco=${banco.get(chave)}`);

    expect(faltandoNoBanco).toEqual([]);
    expect(sobrandoNoBanco).toEqual([]);
    expect(divergentes).toEqual([]);
  });

  it('plano_limites do banco é igual a LIMITES', async () => {
    const admin = createClient(url!, serviceKey!, { auth: { persistSession: false } });

    const { data, error } = await admin.from('plano_limites').select('plano, produtos, fotos');

    expect(error).toBeNull();

    for (const linha of data ?? []) {
      const plano = linha.plano as keyof typeof LIMITES.produtos;

      expect(linha.produtos).toBe(LIMITES.produtos[plano]);
      expect(linha.fotos).toBe(LIMITES.fotosPorProduto[plano]);
    }

    expect((data ?? []).length).toBe(ORDEM.length);
  });

  it('limite de operadores do banco é igual ao esperado', async () => {
    const admin = createClient(url!, serviceKey!, { auth: { persistSession: false } });

    const { data, error } = await admin.from('plans').select('id, limite_operadores');

    expect(error).toBeNull();

    const esperado: Record<string, number | null> = { essencial: 1, pro: 3, scale: null };

    for (const linha of data ?? []) {
      expect(linha.limite_operadores).toBe(esperado[linha.id as string]);
    }
  });
});
