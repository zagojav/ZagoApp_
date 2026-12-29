import { PROFILE_THEMES } from '@/constants/profileTheme';
import { legivel, parLegivel } from '@/utils/contraste';
import type { PersonId } from '@/types/database';

/**
 * Cores das telas de orientação (painel, ajuda, tour, busca), todas tiradas
 * da paleta do perfil ativo. Só se escolhe, entre os tokens que já existem,
 * o que passa AA (4.5:1) sobre cada fundo. Nenhuma cor de marca fixa.
 */
export interface CoresOrientacao {
  pagina: string;
  textoPagina: string;
  mudoPagina: string;
  cartao: string;
  texto: string;
  mudo: string;
  destaque: string;
  linha: string;
  botaoFundo: string;
  botaoTexto: string;
  trilha: string;
  preenchimento: string;
}

export function coresDoPerfil(id: PersonId): CoresOrientacao {
  const t = PROFILE_THEMES[id];
  const botao = parLegivel([t.accent, t.onCardAccent, t.title], [t.onAccent, '#FFFFFF', t.text]);
  return {
    pagina: t.page,
    textoPagina: legivel(t.page, [t.onPage, t.text]),
    mudoPagina: legivel(t.page, [t.textOnPage, t.onPage]),
    cartao: t.card,
    texto: legivel(t.card, [t.text, t.title]),
    mudo: legivel(t.card, [t.textMuted, t.text]),
    destaque: legivel(t.card, [t.onCardAccent, t.text]),
    linha: t.line,
    botaoFundo: botao.fundo,
    botaoTexto: botao.texto,
    trilha: t.track,
    preenchimento: botao.fundo,
  };
}
