import { useState } from 'react';
import { ModalNovidades } from '@/components/ajuda/ModalNovidades';
import { TourGuiado } from '@/components/ajuda/TourGuiado';
import type { PersonId } from '@/types/database';

/**
 * Novidades e tour da Página Inicial. As novidades vão primeiro; o tour só
 * abre depois que elas fecham (nunca dois modais ao mesmo tempo).
 */
export function OrientacaoDaHome({ personId }: { personId: PersonId }) {
  const [novidadesAbertas, setNovidadesAbertas] = useState(true);
  return (
    <>
      <ModalNovidades personId={personId} aoMudarAberto={setNovidadesAbertas} />
      <TourGuiado secao="home" pausado={novidadesAbertas} />
    </>
  );
}
