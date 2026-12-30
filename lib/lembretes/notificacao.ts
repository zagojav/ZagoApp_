// Quando avisar um lembrete no aparelho (notificação local), a partir da
// mesma data livre digitada no cadastro ("07/09", "7/9/2026"...).
import { hojeEmSaoPaulo, interpretarDataLivre } from '@/lib/hoje/data';

/** Horário fixo do aviso: o cadastro de lembrete não pede hora, só data. */
export const HORA_DO_AVISO_BRASILIA = 9;

/**
 * Instante (Date real, UTC por baixo) em que o aviso deste lembrete deveria
 * disparar, ou null quando a data não dá pra entender ou o horário já passou
 * (lembrete de hoje depois das 9h, ou de uma data que já foi).
 */
export function dataDoAviso(dataTexto: string, agora: Date = new Date()): Date | null {
  const hoje = hojeEmSaoPaulo(agora);
  const d = interpretarDataLivre(dataTexto, hoje);
  if (!d) return null;
  // Brasília é sempre UTC-3 (sem horário de verão desde 2019): 9h lá = 12h UTC.
  const momento = new Date(Date.UTC(d.ano, d.mes - 1, d.dia, HORA_DO_AVISO_BRASILIA + 3, 0, 0));
  return momento.getTime() > agora.getTime() ? momento : null;
}
