// Ações de interface compartilhadas pelas telas da aba (abrir o "Lançar" e mostrar avisos).
import { createContext, useContext } from 'react';
import type { Transacao } from '@/lib/financas/tipos';

export interface AbrirLancar {
  /** Lançamento existente para editar. */
  editando?: Transacao;
  /** Valores iniciais de um lançamento novo. */
  inicial?: { tipo?: 'despesa' | 'receita' | 'transferencia'; pago?: boolean; data?: string; categoriaId?: string };
}

export interface Aviso {
  texto: string;
  /** Ação rápida, por exemplo "Desfazer". */
  acao?: { rotulo: string; onPress: () => void };
  /** Em milissegundos. Padrão 5000. */
  duracao?: number;
  tom?: 'ok' | 'erro';
}

export interface UiFinancas {
  abrirLancar: (o?: AbrirLancar) => void;
  mostrarAviso: (a: Aviso) => void;
  abrirOnboarding: () => void;
}

export const UiContexto = createContext<UiFinancas | null>(null);

export function useUi(): UiFinancas {
  const c = useContext(UiContexto);
  if (!c) throw new Error('useUi fora do UiProvider');
  return c;
}
