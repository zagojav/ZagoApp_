import { describe, expect, it } from 'vitest';
import { faturaDaCompra } from './fatura';

describe('faturaDaCompra', () => {
  it('compra antes do fechamento entra na fatura do mês (vence depois do fechamento)', () => {
    // fecha dia 10, vence dia 17
    const f = faturaDaCompra('2026-12-05', 10, 17);
    expect(f).toEqual({ mesFatura: '2026-12', fechamento: '2026-12-10', vencimento: '2026-12-17' });
  });
  it('compra no dia do fechamento ainda entra', () => {
    expect(faturaDaCompra('2026-12-10', 10, 17).mesFatura).toBe('2026-12');
  });
  it('compra depois do fechamento cai na fatura seguinte', () => {
    const f = faturaDaCompra('2026-12-11', 10, 17);
    expect(f).toEqual({ mesFatura: '2027-01', fechamento: '2027-01-10', vencimento: '2027-01-17' });
  });
  it('vencimento no mês seguinte ao fechamento (fecha 25, vence 5)', () => {
    expect(faturaDaCompra('2026-01-20', 25, 5)).toEqual({ mesFatura: '2026-02', fechamento: '2026-01-25', vencimento: '2026-02-05' });
    expect(faturaDaCompra('2026-01-26', 25, 5)).toEqual({ mesFatura: '2026-03', fechamento: '2026-02-25', vencimento: '2026-03-05' });
  });
  it('virada de ano', () => {
    expect(faturaDaCompra('2026-12-28', 25, 5)).toEqual({ mesFatura: '2027-02', fechamento: '2027-01-25', vencimento: '2027-02-05' });
  });
  it('fechamento 31 em mês curto usa o último dia', () => {
    expect(faturaDaCompra('2026-02-28', 31, 10).fechamento).toBe('2026-02-28');
  });
});
