import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '@/services/firebase';
import { criarOuvinteCompartilhado } from '@/utils/ouvinteCompartilhado';
import { useOuvinteCompartilhado } from '@/hooks/useOuvinteCompartilhado';
import type { ErroAmigavel } from '@/utils/erros';

export interface ItemMercadoResumo {
  id: string;
  product: string;
  collected: boolean;
  addedBy: string | null;
}

// Leitura apenas, compartilhada entre o painel Hoje, a busca e o "Começar
// aqui" (um listener só, sem a migração que a tela de Listas faz).
const ouvinteItensMercado = criarOuvinteCompartilhado<ItemMercadoResumo[]>('[COMPRAS]', [], (aoReceber, aoFalhar) =>
  onSnapshot(
    collection(db, 'shopping_lists', 'mercado', 'items'),
    (snap) =>
      aoReceber(
        snap.docs.map((d) => {
          const dados = d.data();
          return {
            id: d.id,
            product: typeof dados.product === 'string' ? dados.product : '',
            collected: Boolean(dados.collected),
            addedBy: typeof dados.addedBy === 'string' ? dados.addedBy : null,
          };
        })
      ),
    aoFalhar
  )
);

export function useItensMercado(): { itens: ItemMercadoResumo[]; loading: boolean; error: ErroAmigavel | null } {
  const { dados, carregando, erro } = useOuvinteCompartilhado(ouvinteItensMercado);
  return { itens: dados, loading: carregando, error: erro };
}
