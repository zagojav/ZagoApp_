import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '@/services/firebase';
import { criarOuvinteCompartilhado } from '@/utils/ouvinteCompartilhado';
import { useOuvinteCompartilhado } from '@/hooks/useOuvinteCompartilhado';
import type { ErroAmigavel } from '@/utils/erros';
import { PERSON_ORDER, PERSON_PROFILES } from '@/constants/personProfiles';
import type { FamilyUser, PersonId } from '@/types/database';

export interface FamilyMember extends FamilyUser {
  colors: (typeof PERSON_PROFILES)[PersonId]['colors'];
  image: number;
}

interface UseFamilyResult {
  members: FamilyMember[];
  loading: boolean;
  error: ErroAmigavel | null;
}

// Um listener só de `users` para o app todo (o menu e o botão da foto abriam
// um cada, ao mesmo tempo).
const ouvinteFamilia = criarOuvinteCompartilhado<FamilyMember[]>('[FAMILIA]', [], (aoReceber, aoFalhar) =>
  onSnapshot(
    collection(db, 'users'),
    (snapshot) => {
      const byId = new Map<string, FamilyUser>();
      snapshot.forEach((docSnap) => {
        byId.set(docSnap.id, { id: docSnap.id, ...docSnap.data() } as FamilyUser);
      });
      aoReceber(
        PERSON_ORDER.filter((id) => byId.has(id)).map((id) => {
          const user = byId.get(id)!;
          const profile = PERSON_PROFILES[id];
          return { ...user, colors: profile.colors, image: profile.image };
        })
      );
    },
    aoFalhar
  )
);

export function useFamily(): UseFamilyResult {
  const { dados: members, carregando: loading, erro: error } = useOuvinteCompartilhado(ouvinteFamilia);
  return { members, loading, error };
}
