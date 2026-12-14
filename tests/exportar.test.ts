import { describe, expect, it } from 'vitest';
import { celulaPdf } from '@/app/lib/exportar';

describe('exportar', () => {
  it('formata células numéricas para PDF no padrão pt-BR', () => {
    expect(celulaPdf(1250.5, 'moeda')).toMatch(/1\.250,50/);
    expect(celulaPdf(12.34, 'percentual')).toBe('12,3%');
    expect(celulaPdf(7.8, 'inteiro')).toBe('8');
    expect(celulaPdf(10, 'texto')).toBe('10,00');
    expect(celulaPdf(null, 'moeda')).toBe('');
    expect(celulaPdf(undefined, 'texto')).toBe('');
  });
});
