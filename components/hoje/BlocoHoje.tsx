import { AvisoLembretes } from '@/components/hoje/AvisoLembretes';
import { PainelHoje } from '@/components/hoje/PainelHoje';
import { useContasAVencer } from '@/hooks/useContasAVencer';
import { useSharedActivities } from '@/hooks/useSharedActivities';
import type { LembreteBasico } from '@/lib/hoje/hoje';
import type { PersonId } from '@/types/database';

interface Props {
  personId: PersonId;
  lembretes: (LembreteBasico & { id: string })[];
  carregandoLembretes: boolean;
  aoAbrirLembrete: (id: string) => void;
}

/**
 * Tudo da orientação do dia na Home num componente só: o aviso de lembretes
 * (F2) e o painel Hoje (F1), com as contas a vencer do módulo Finanças. A
 * tela pessoal só precisa montar este bloco. As atividades vêm do listener
 * compartilhado (não abre outro).
 */
export function BlocoHoje({ personId, lembretes, carregandoLembretes, aoAbrirLembrete }: Props) {
  const { activities, loading } = useSharedActivities();
  const contas = useContasAVencer(personId);
  return (
    <>
      <AvisoLembretes personId={personId} lembretes={lembretes} aoAbrirLembrete={aoAbrirLembrete} />
      <PainelHoje
        personId={personId}
        atividades={activities}
        lembretes={lembretes}
        carregandoTarefas={loading || carregandoLembretes}
        aoAbrirLembrete={aoAbrirLembrete}
        contas={contas}
      />
    </>
  );
}
