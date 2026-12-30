// Ponte entre Finanças e o painel Hoje: das despesas em aberto, monta o
// formato que `ContaAVencer` espera (ver lib/hoje/hoje.ts).
import type { ContaAVencer } from '@/lib/hoje/hoje';
import { formatarDataBR } from '@/lib/financas/datas';
import type { Transacao } from '@/lib/financas/tipos';

/** Mesmo filtro da Resumo ("A pagar em 7 dias"): só despesa; a receber não entra aqui. */
export function contasAVencerDeTransacoes(transacoes: Transacao[]): ContaAVencer[] {
  return transacoes
    .filter((t) => t.tipo === 'despesa')
    .map((t) => ({
      id: t.id,
      descricao: t.descricao || 'A pagar',
      vencimento: formatarDataBR(t.data),
      valorCentavos: t.valorCentavos,
    }));
}
