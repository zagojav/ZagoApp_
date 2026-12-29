import { useCallback, useEffect, useState } from 'react';
import { arrayRemove, arrayUnion, collection, doc, onSnapshot, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/services/firebase';
import { registrarErro, type ErroAmigavel } from '@/utils/erros';
import type { Pet, PetNote } from '@/types/database';

interface UsePetsResult {
  pets: Pet[];
  loading: boolean;
  /** Erro do listener, já traduzido (antes só ia para o console). */
  error: ErroAmigavel | null;
  saveNotes: (petId: string, notes: PetNote[]) => Promise<void>;
  addNote: (petId: string, note: PetNote) => Promise<void>;
  removeNote: (petId: string, note: PetNote) => Promise<void>;
}

// Shared/family data — every profile reads and writes the same 5 pet docs
// (seeded by ensurePetsSeeded), kept in real time via onSnapshot.
export function usePets(): UsePetsResult {
  const [pets, setPets] = useState<Pet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ErroAmigavel | null>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'pets'),
      (snapshot) => {
        const items = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as Pet));
        setPets(items);
        setLoading(false);
      },
      (error) => {
        setError(registrarErro('[PETS]', 'ouvir', error, 'carregar'));
        setLoading(false);
      }
    );
    return unsubscribe;
  }, []);

  const saveNotes = useCallback(async (petId: string, notes: PetNote[]) => {
    await updateDoc(doc(db, 'pets', petId), { notes, updatedAt: serverTimestamp() });
  }, []);

  // Incluir e excluir mexem só na anotação em questão. Antes regravavam o
  // array inteiro a partir da cópia local: duas pessoas anotando no mesmo pet
  // ao mesmo tempo faziam a anotação de uma sumir (a última gravação ganhava).
  const addNote = useCallback(async (petId: string, note: PetNote) => {
    await updateDoc(doc(db, 'pets', petId), { notes: arrayUnion(note), updatedAt: serverTimestamp() });
  }, []);

  const removeNote = useCallback(async (petId: string, note: PetNote) => {
    await updateDoc(doc(db, 'pets', petId), { notes: arrayRemove(note), updatedAt: serverTimestamp() });
  }, []);

  return { pets, loading, error, saveNotes, addNote, removeNote };
}
