import { describe, expect, it } from 'vitest';
import { celulaCsv, celulaPdf } from '@/app/lib/exportar';

describe('exportar', () => {
  it('formata células numéricas para PDF no padrão pt-BR', () => {
    expect(celulaPdf(1250.5, 'moeda')).toMatch(/1\.250,50/);
    expect(celulaPdf(12.34, 'percentual')).toBe('12,3%');
    expect(celulaPdf(7.8, 'inteiro')).toBe('8');
    expect(celulaPdf(10, 'texto')).toBe('10,00');
    expect(celulaPdf(null, 'moeda')).toBe('');
    expect(celulaPdf(undefined, 'texto')).toBe('');
  });

  it('protege células de texto contra CSV injection e formata números com vírgula', () => {
    expect(celulaCsv('=SUM(A1:A2)', 'texto')).toBe("'=SUM(A1:A2)");
    expect(celulaCsv('+1+1;x', 'texto')).toBe(`"'+1+1;x"`);
    expect(celulaCsv('@cmd', 'texto')).toBe("'@cmd");
    expect(celulaCsv(-15.5, 'moeda')).toBe('-15,50');
    expect(celulaCsv(12.8, 'inteiro')).toBe('13');
  });
});
