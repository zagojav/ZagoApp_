import { useEffect, useState } from 'react';
import { contasAVencerDeTransacoes } from '@/lib/financas/contasAVencer';
import type { ContaAVencer } from '@/lib/hoje/hoje';
import { normalizarTransacao } from '@/lib/financas/normalizar';
import { ouvirColecao, restricaoPendentes } from '@/services/financas/repositorio';
import type { PersonId } from '@/types/database';

/**
 * Despesas em aberto (pago === false) do módulo Finanças, para o painel Hoje
 * mostrar "Contas a vencer". Falha de leitura não acusa nada ao painel — ele
 * é um resumo, não a fonte da verdade; a aba Finanças já mostra o erro de
 * verdade.
 */
export function useContasAVencer(personId: PersonId): ContaAVencer[] {
  const [contas, setContas] = useState<ContaAVencer[]>([]);

  useEffect(() => {
    setContas([]);
    return ouvirColecao(
      personId,
      'transacoes',
      (docs) => setContas(contasAVencerDeTransacoes(docs.map(({ id, dados }) => normalizarTransacao(id, dados)))),
      () => setContas([]),
      restricaoPendentes()
    );
  }, [personId]);

  return contas;
}
