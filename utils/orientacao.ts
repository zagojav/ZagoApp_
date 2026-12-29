// Estado dos tours guiados no aparelho (por perfil), em armazenamento local.
import { salvar } from '@/utils/storage';
import { SECOES_TOUR, chaveTour, type SecaoTour } from '@/lib/orientacao/orientacao';

/** Tours que a pessoa tocou em "Pular" nesta sessão: não voltam até reabrir o app. */
const puladosNaSessao = new Set<string>();

export const tourPuladoNaSessao = (perfil: string, secao: SecaoTour) => puladosNaSessao.has(chaveTour(perfil, secao));
export const pularTourNaSessao = (perfil: string, secao: SecaoTour) => {
  puladosNaSessao.add(chaveTour(perfil, secao));
};

/** "Não mostrar de novo": guarda no aparelho, só deste perfil. */
export async function silenciarTour(perfil: string, secao: SecaoTour): Promise<void> {
  await salvar(chaveTour(perfil, secao), true);
}

/** Botão "Rever os tours" da Ajuda: apaga o "já vi" de todas as seções. */
export async function reabrirTours(perfil: string): Promise<void> {
  for (const secao of SECOES_TOUR) {
    puladosNaSessao.delete(chaveTour(perfil, secao));
    await salvar(chaveTour(perfil, secao), null);
  }
}
