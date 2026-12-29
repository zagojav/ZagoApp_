import { describe, expect, it, vi } from 'vitest';

vi.mock('@/utils/alert', () => ({ showAlert: vi.fn() }));

import { criarOuvinteCompartilhado } from '@/utils/ouvinteCompartilhado';
import { blend, contraste, legivel, MINIMO_AA, parLegivel } from '@/utils/contraste';
import { CALENDAR_THEMES, PROFILE_THEMES } from '@/constants/profileTheme';

describe('criarOuvinteCompartilhado', () => {
  it('abre um listener só para vários inscritos e fecha com o último', () => {
    const fechar = vi.fn();
    let entregar: (d: number[]) => void = () => {};
    const iniciar = vi.fn((aoReceber: (d: number[]) => void) => {
      entregar = aoReceber;
      return fechar;
    });
    const ouvinte = criarOuvinteCompartilhado('[T]', [] as number[], iniciar);

    const a = vi.fn();
    const b = vi.fn();
    const sairA = ouvinte.inscrever(a);
    const sairB = ouvinte.inscrever(b);
    expect(iniciar).toHaveBeenCalledTimes(1);

    entregar([1, 2]);
    expect(a).toHaveBeenLastCalledWith({ dados: [1, 2], carregando: false, erro: null });
    expect(b).toHaveBeenLastCalledWith({ dados: [1, 2], carregando: false, erro: null });

    sairA();
    expect(fechar).not.toHaveBeenCalled();
    sairB();
    expect(fechar).toHaveBeenCalledTimes(1);
    // Sem inscritos, não guarda o dado da pessoa anterior.
    expect(ouvinte.atual()).toEqual({ dados: [], carregando: true, erro: null });
  });

  it('erro do listener vira estado, sem carregar para sempre', () => {
    const espiao = vi.spyOn(console, 'error').mockImplementation(() => {});
    let falhar: (e: unknown) => void = () => {};
    const ouvinte = criarOuvinteCompartilhado('[T]', 0, (_ok, aoFalhar) => {
      falhar = aoFalhar;
      return () => {};
    });
    const f = vi.fn();
    ouvinte.inscrever(f);
    falhar({ code: 'permission-denied' });
    expect(f).toHaveBeenLastCalledWith(
      expect.objectContaining({ carregando: false, erro: expect.objectContaining({ tipo: 'permissao' }) })
    );
    espiao.mockRestore();
  });
});

describe('contraste', () => {
  it('bate com os valores conhecidos da WCAG', () => {
    expect(contraste('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contraste('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('legivel escolhe o primeiro token que passa AA', () => {
    expect(legivel('#FFFFFF', ['#EEEEEE', '#222222'])).toBe('#222222');
    expect(legivel('#000000', ['#FFFFFF', '#222222'])).toBe('#FFFFFF');
  });

  // Confere as combinações de texto que as telas usam depois da correção.
  it('os pares usados nas telas pessoais e nos calendários passam AA', () => {
    for (const t of Object.values(PROFILE_THEMES)) {
      expect(contraste(t.erro, t.page)).toBeGreaterThanOrEqual(MINIMO_AA);
      expect(contraste(legivel(t.card, [t.textMuted, t.textOnPage, t.text]), t.card)).toBeGreaterThanOrEqual(MINIMO_AA);
    }
    for (const t of Object.values(CALENDAR_THEMES)) {
      const { fundo, texto } = parLegivel([t.headerBg, t.accent], [t.headerText, t.onAccent, t.ink]);
      expect(contraste(texto, fundo)).toBeGreaterThanOrEqual(MINIMO_AA);
      for (const f of [t.page, t.surface, t.soft]) {
        expect(contraste(legivel(f, [t.inkSoft, t.deep, t.ink]), f)).toBeGreaterThanOrEqual(MINIMO_AA);
      }
    }
    for (const t of Object.values(PROFILE_THEMES)) {
      const cab = parLegivel([t.headerBg, t.accent], [t.headerSubtitle, t.headerTitle, t.text]);
      expect(contraste(cab.texto, cab.fundo)).toBeGreaterThanOrEqual(MINIMO_AA);
      const est = parLegivel([t.statsBg, t.accent], [t.statsLabel, t.statsText, t.text]);
      expect(contraste(est.texto, est.fundo)).toBeGreaterThanOrEqual(MINIMO_AA);
      expect(contraste(legivel(t.accent, [t.onAccent, t.page, t.text]), t.accent)).toBeGreaterThanOrEqual(MINIMO_AA);
      expect(contraste(legivel(t.cardSunken, [t.textMuted, t.textOnPage, t.text]), t.cardSunken)).toBeGreaterThanOrEqual(MINIMO_AA);
      const selo = blend(t.accentSoft, t.card);
      expect(contraste(legivel(selo, [t.onCardAccent, t.text]), selo)).toBeGreaterThanOrEqual(MINIMO_AA);
    }
  });
});
