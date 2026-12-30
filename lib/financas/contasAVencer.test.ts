import { describe, expect, it } from 'vitest';
import { contasAVencerDeTransacoes } from './contasAVencer';
import type { Transacao } from './tipos';

const base: Transacao = {
  id: '1',
  tipo: 'despesa',
  valorCentavos: 1000,
  data: '2026-12-30',
  descricao: 'Luz',
  categoriaId: null,
  contaId: null,
  contaDestinoId: null,
  pago: false,
  pagoEm: null,
  parcelaGrupoId: null,
  parcelaNumero: null,
  parcelaTotal: null,
  recorrenciaId: null,
  mesFatura: null,
  criadoEm: 0,
};

describe('contasAVencerDeTransacoes', () => {
  it('converte despesa em aberto no formato do painel Hoje, com data em DD/MM/AAAA', () => {
    expect(contasAVencerDeTransacoes([base])).toEqual([{ id: '1', descricao: 'Luz', vencimento: '30/12/2026', valorCentavos: 1000 }]);
  });

  it('receita pendente não é "conta a vencer" (é a receber, não a pagar)', () => {
    expect(contasAVencerDeTransacoes([{ ...base, tipo: 'receita' }])).toEqual([]);
  });

  it('sem descrição, usa "A pagar"', () => {
    expect(contasAVencerDeTransacoes([{ ...base, descricao: '' }])[0].descricao).toBe('A pagar');
  });
});
