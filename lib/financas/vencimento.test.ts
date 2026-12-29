import { describe, expect, it } from 'vitest';
import { seloDeVencimento } from './vencimento';

const hoje = '2026-12-29';

describe('selo de vencimento', () => {
  it('vence hoje', () => expect(seloDeVencimento('2026-12-29', hoje)).toMatchObject({ texto: 'Vence hoje', tom: 'aviso' }));
  it('em até 3 dias', () => {
    expect(seloDeVencimento('2026-12-30', hoje)).toMatchObject({ texto: 'Vence em 1 dia', tom: 'aviso' });
    expect(seloDeVencimento('2027-01-01', hoje)).toMatchObject({ texto: 'Vence em 3 dias', tom: 'aviso' });
  });
  it('mais longe fica neutro, com a data', () => expect(seloDeVencimento('2027-01-02', hoje)).toMatchObject({ texto: 'Vence dia 02/01', tom: 'neutro' }));
  it('atrasada', () => {
    expect(seloDeVencimento('2026-12-28', hoje)).toMatchObject({ texto: 'Atrasada há 1 dia', tom: 'despesa' });
    expect(seloDeVencimento('2026-12-20', hoje)).toMatchObject({ texto: 'Atrasada há 9 dias', tom: 'despesa' });
  });
  it('a receber usa outro verbo', () => expect(seloDeVencimento('2026-12-29', hoje, true).texto).toBe('Recebe hoje'));
  it('mais urgente tem número menor', () => {
    expect(seloDeVencimento('2026-12-20', hoje).urgencia).toBeLessThan(seloDeVencimento('2026-12-29', hoje).urgencia);
  });
});
