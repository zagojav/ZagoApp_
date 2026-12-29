import { PERSON_PROFILES } from '@/constants/personProfiles';
import { PROFILE_THEMES } from '@/constants/profileTheme';
import { parLegivel } from '@/utils/contraste';
import type { PersonId } from '@/types/database';

/**
 * Fundo + texto legível (AA) na cor de cada pessoa, para selos, chips, o
 * menu lateral e o botão da foto.
 *
 * Antes usava `colors.secondary` sobre `colors.primary` direto, e isso dava
 * 2.0:1 no Vander (verde sobre quase preto), 3.2:1 na Emanuella e 4.35:1 na
 * Amanda. Aqui o fundo continua sendo a cor da pessoa (`primary`, ou o
 * `hover` da mesma paleta quando nenhum texto passa sobre ela) e o texto é o
 * primeiro token da paleta que passa 4.5:1.
 */
export function corDaPessoa(id: PersonId): { fundo: string; texto: string } {
  const { colors } = PERSON_PROFILES[id];
  const tema = PROFILE_THEMES[id];
  return parLegivel(
    [colors.primary, colors.hover],
    [colors.secondary, colors.accent, tema.headerTitle, tema.onAccent, tema.text]
  );
}
