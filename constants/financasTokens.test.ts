import { describe, expect, it } from 'vitest';
import { PROFILE_THEMES } from '@/constants/profileTheme';
import { TOKENS_FINANCAS } from '@/constants/financasTokens';
import { contraste } from '@/lib/financas/cores';
import type { PersonId } from '@/types/database';

const perfis = Object.keys(PROFILE_THEMES) as PersonId[];

describe.each(perfis)('tokens de finanças: %s', (perfil) => {
  const tema = PROFILE_THEMES[perfil];
  const tk = TOKENS_FINANCAS[perfil];
  const superficies = [tema.page, tema.card, tema.cardSunken];

  it('receita, despesa e aviso passam AA (4.5:1) em todas as superfícies', () => {
    for (const cor of [tk.receita, tk.despesa, tk.aviso, tk.suave, tk.destaqueTexto]) {
      for (const s of superficies) expect(contraste(cor, s)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('texto colorido passa AA também sobre os fundos suaves de selo', () => {
    expect(contraste(tk.receita, tk.receitaSuave)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(tk.despesa, tk.despesaSuave)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(tk.aviso, tk.avisoSuave)).toBeGreaterThanOrEqual(4.5);
  });

  it('texto do botão passa AA sobre o destaque', () => {
    expect(contraste(tk.sobreDestaque, tema.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it('texto e rótulo do cartão de destaque do Resumo passam AA sobre o fundo dele', () => {
    expect(contraste(tk.heroTexto, tema.statsBg)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(tk.heroRotulo, tema.statsBg)).toBeGreaterThanOrEqual(4.5);
  });

  it('cores de gráfico têm 3:1 contra página e cartão e são distintas', () => {
    expect(tk.categorias).toHaveLength(8);
    for (const cor of tk.categorias) {
      expect(contraste(cor, tema.card)).toBeGreaterThanOrEqual(3);
      expect(contraste(cor, tema.page)).toBeGreaterThanOrEqual(3);
    }
    expect(new Set(tk.categorias).size).toBeGreaterThanOrEqual(6);
  });

  it('entrou e saiu não são a mesma cor', () => {
    expect(tk.receita).not.toBe(tk.despesa);
  });
});

describe('texto principal da paleta (base do app)', () => {
  it.each(perfis)('%s: texto sobre cartão passa AA', (perfil) => {
    const tema = PROFILE_THEMES[perfil];
    expect(contraste(tema.text, tema.card)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(tema.onPage, tema.page)).toBeGreaterThanOrEqual(4.5);
  });
});
