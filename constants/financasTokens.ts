/**
 * Tokens semânticos das Finanças, derivados da paleta do perfil ativo.
 *
 * Nenhuma cor de marca é escrita aqui. O que existe é uma receita:
 *  - o MATIZ de cada papel (verde para entrou, vermelho para saiu, âmbar para
 *    atenção) é só um significado universal;
 *  - a SATURAÇÃO vem da cor de destaque do perfil (perfis mais sóbrios
 *    ganham tons mais sóbrios);
 *  - a LUMINOSIDADE é ajustada até passar no contraste AA (4.5:1 para texto,
 *    3:1 para gráfico) contra TODAS as superfícies da paleta (página, cartão
 *    e cartão rebaixado).
 *
 * `testes` conferem as 6 paletas. Cor nunca é o único indicador: as telas
 * sempre somam sinal (+/−), seta e texto.
 */
import { PROFILE_THEMES, type ProfileTheme } from '@/constants/profileTheme';
import { ajustarParaContraste, contraste, hexParaRgb, hslParaHex, misturar, rgbParaHsl } from '@/lib/financas/cores';
import type { PersonId } from '@/types/database';

export interface TokensFinancas {
  /** Texto e ícones de "Entrou" (verde derivado). */
  receita: string;
  /** Texto e ícones de "Saiu" (vermelho derivado). */
  despesa: string;
  /** Texto de atenção (âmbar derivado). */
  aviso: string;
  /** Fundos suaves para selos e faixas. O texto da cor correspondente passa AA sobre eles. */
  receitaSuave: string;
  despesaSuave: string;
  avisoSuave: string;
  /** Texto secundário garantido AA sobre página e cartões. */
  suave: string;
  /** Destaque como texto/link sobre cartão, AA. */
  destaqueTexto: string;
  /** Texto sobre o botão de destaque, AA sobre `accent`. */
  sobreDestaque: string;
  /** Texto principal e rótulo sobre o cartão de destaque (statsBg), AA. */
  heroTexto: string;
  heroRotulo: string;
  /** Cores de fatias e barras (gráficos, 3:1 contra o cartão). */
  categorias: string[];
}

const MATIZ = { receita: 145, despesa: 5, aviso: 38 } as const;

function limitar(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function tokensFinancas(tema: ProfileTheme): TokensFinancas {
  const superficies = [tema.page, tema.card, tema.cardSunken];
  const saturacao = limitar(rgbParaHsl(hexParaRgb(tema.accent)).s, 0.45, 0.75);
  const luzBase = 0.4;

  const suaveDe = (matiz: number) => misturar(tema.card, hslParaHex({ h: matiz, s: saturacao, l: luzBase }), 0.14);
  const receitaSuave = suaveDe(MATIZ.receita);
  const despesaSuave = suaveDe(MATIZ.despesa);
  const avisoSuave = suaveDe(MATIZ.aviso);

  const texto = (matiz: number, suave: string) =>
    ajustarParaContraste({ h: matiz, s: saturacao, l: luzBase }, [...superficies, suave], 4.5);

  const hslMuted = rgbParaHsl(hexParaRgb(tema.textMuted));
  const hslAcento = rgbParaHsl(hexParaRgb(tema.onCardAccent));

  // Texto sobre o botão: o da paleta, se passar AA; senão o primeiro texto da paleta que passa.
  const candidatosBotao = [tema.onAccent, tema.page, tema.text, tema.statsBg, tema.headerBg];
  const sobreDestaque =
    candidatosBotao.find((c) => contraste(c, tema.accent) >= 4.5) ??
    (contraste('#FFFFFF', tema.accent) >= contraste('#000000', tema.accent) ? '#FFFFFF' : '#000000');

  // Cartão de destaque do Resumo: usa o texto da paleta se passar AA, senão o melhor candidato.
  const melhorSobre = (fundo: string, preferidos: string[]) =>
    preferidos.find((c) => contraste(c, fundo) >= 4.5) ?? (contraste('#FFFFFF', fundo) >= contraste('#000000', fundo) ? '#FFFFFF' : '#000000');
  const heroTexto = melhorSobre(tema.statsBg, [tema.statsText, tema.onPage, tema.text, tema.page]);
  const heroRotulo = melhorSobre(tema.statsBg, [tema.statsLabel, tema.statsText, tema.onPage, tema.text, tema.page]);

  // Categorias: giram a partir do matiz do destaque do perfil.
  const matizBase = rgbParaHsl(hexParaRgb(tema.accent)).h;
  const categorias = Array.from({ length: 8 }, (_, i) =>
    ajustarParaContraste({ h: matizBase + i * 45, s: limitar(saturacao + 0.05, 0.5, 0.8), l: 0.5 }, [tema.page, tema.card], 3)
  );

  return {
    receita: texto(MATIZ.receita, receitaSuave),
    despesa: texto(MATIZ.despesa, despesaSuave),
    aviso: texto(MATIZ.aviso, avisoSuave),
    receitaSuave,
    despesaSuave,
    avisoSuave,
    suave: ajustarParaContraste(hslMuted, superficies, 4.5),
    destaqueTexto: ajustarParaContraste(hslAcento, superficies, 4.5),
    sobreDestaque,
    heroTexto,
    heroRotulo,
    categorias,
  };
}

export const TOKENS_FINANCAS: Record<PersonId, TokensFinancas> = Object.fromEntries(
  (Object.keys(PROFILE_THEMES) as PersonId[]).map((id) => [id, tokensFinancas(PROFILE_THEMES[id])])
) as Record<PersonId, TokensFinancas>;
