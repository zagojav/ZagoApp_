import { describe, expect, it } from 'vitest';
import { dataDoAviso } from './notificacao';

describe('dataDoAviso', () => {
  it('data futura vira 9h de Brasília (12h UTC) daquele dia', () => {
    const agora = new Date('2026-12-28T10:00:00Z');
    expect(dataDoAviso('30/12/2026', agora)?.toISOString()).toBe('2026-12-30T12:00:00.000Z');
  });

  it('sem ano, assume o ano de hoje', () => {
    const agora = new Date('2026-12-28T10:00:00Z');
    expect(dataDoAviso('30/12', agora)?.toISOString()).toBe('2026-12-30T12:00:00.000Z');
  });

  it('hoje antes das 9h ainda avisa; depois das 9h, não (não inventa atraso)', () => {
    const antes = new Date('2026-12-30T11:00:00Z'); // 8h em Brasília
    const depois = new Date('2026-12-30T13:00:00Z'); // 10h em Brasília
    expect(dataDoAviso('30/12/2026', antes)).not.toBeNull();
    expect(dataDoAviso('30/12/2026', depois)).toBeNull();
  });

  it('data que já passou não avisa', () => {
    expect(dataDoAviso('01/01/2026', new Date('2026-12-28T10:00:00Z'))).toBeNull();
  });

  it('texto que não é uma data (livre, tipo "semana que vem") não avisa', () => {
    expect(dataDoAviso('semana que vem', new Date('2026-12-28T10:00:00Z'))).toBeNull();
  });
});
