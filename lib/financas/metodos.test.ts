import { describe, expect, it } from 'vitest';
import { METODOS, exemploDoMetodo } from './metodos';

describe('métodos de planejamento', () => {
  it('os 4 métodos existem, com explicação curta e sem travessão', () => {
    expect(METODOS.map((m) => m.id)).toEqual(['50-30-20', 'envelopes', 'pague-se-primeiro', 'base-zero']);
    for (const m of METODOS) {
      expect(m.explicacao.length).toBeLessThan(200);
      expect(m.explicacao).not.toMatch(/[—–]/);
    }
  });
  it('exemplo usa a renda da pessoa', () => {
    expect(exemploDoMetodo('50-30-20', 400000)).toBe('Com R$ 4.000,00: R$ 2.000,00 para o essencial, R$ 1.200,00 para o que você quer e R$ 800,00 para guardar.');
    expect(exemploDoMetodo('pague-se-primeiro', 400000, 10)).toContain('R$ 400,00 (10%)');
    expect(exemploDoMetodo('base-zero', 400000)).toContain('R$ 0,00');
    expect(exemploDoMetodo('envelopes', 400000)).toContain('R$ 3.600,00');
  });
  it('sem renda pede a renda', () => {
    expect(exemploDoMetodo('envelopes', 0)).toContain('renda');
  });
});
