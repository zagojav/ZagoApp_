import { describe, expect, it } from 'vitest';
import {
  acharDuplicada,
  dataDaRecorrencia,
  escolherDoGrupo,
  lancamentoDaRecorrencia,
  lancamentoDoAporte,
  mesesPendentesDaRecorrencia,
  montarLancamentos,
  pagoPadrao,
  validarLancamento,
  type EntradaLancamento,
} from './lancamento';
import type { Conta, Recorrencia, Transacao } from './tipos';

const hoje = '2026-12-29';
let n = 0;
const novoId = () => `id${++n}`;
const op = { hoje, conta: null, novoId, agora: 1 };

const base: EntradaLancamento = { tipo: 'despesa', valorCentavos: 10000, data: hoje, descricao: ' Mercado ', categoriaId: 'mercado', contaId: 'c1' };

const cartao: Conta = {
  id: 'nu',
  nome: 'Cartão',
  tipo: 'cartao',
  saldoInicialCentavos: 0,
  saldoCentavos: 0,
  diaFechamento: 10,
  diaVencimento: 17,
  limiteCentavos: null,
  arquivada: false,
  criadoEm: 0,
};

describe('validação', () => {
  it('bloqueia zero, negativo e fracionado', () => {
    expect(validarLancamento({ ...base, valorCentavos: 0 })).toBe('valor-zero');
    expect(validarLancamento({ ...base, valorCentavos: -5 })).toBe('valor-zero');
    expect(validarLancamento({ ...base, valorCentavos: 10.5 })).toBe('valor-zero');
  });
  it('exige categoria (exceto transferência) e contas diferentes', () => {
    expect(validarLancamento({ ...base, categoriaId: null })).toBe('sem-categoria');
    expect(validarLancamento({ ...base, tipo: 'transferencia', categoriaId: null, contaId: 'a', contaDestinoId: null })).toBe('sem-conta');
    expect(validarLancamento({ ...base, tipo: 'transferencia', categoriaId: null, contaId: 'a', contaDestinoId: 'a' })).toBe('contas-iguais');
    expect(validarLancamento({ ...base, tipo: 'transferencia', categoriaId: null, contaId: 'a', contaDestinoId: 'b' })).toBeNull();
  });
  it('data e parcelas', () => {
    expect(validarLancamento({ ...base, data: '2026-02-30' })).toBe('data-invalida');
    expect(validarLancamento({ ...base, parcelas: 25 })).toBe('parcelas-invalidas');
    expect(validarLancamento({ ...base, parcelas: 24 })).toBeNull();
  });
});

describe('montagem', () => {
  it('lançamento simples, pago por padrão se for hoje ou passado', () => {
    const [t] = montarLancamentos(base, op);
    expect(t).toMatchObject({ valorCentavos: 10000, descricao: 'Mercado', pago: true, parcelaGrupoId: null });
  });
  it('data futura vira conta a pagar', () => {
    const [t] = montarLancamentos({ ...base, data: '2027-01-05' }, op);
    expect(t.pago).toBe(false);
    expect(pagoPadrao('2027-01-05', hoje, null)).toBe(false);
  });
  it('compra no cartão é sempre paga (entra na fatura)', () => {
    expect(pagoPadrao('2027-03-05', hoje, cartao)).toBe(true);
  });
  it('parcelas: resto na última, grupo comum, datas mensais sem escorregar', () => {
    const lista = montarLancamentos({ ...base, valorCentavos: 10000, data: '2026-01-31', parcelas: 3 }, op);
    expect(lista.map((t) => t.valorCentavos)).toEqual([3333, 3333, 3334]);
    expect(lista.map((t) => t.data)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
    expect(new Set(lista.map((t) => t.parcelaGrupoId)).size).toBe(1);
    expect(lista[0].parcelaGrupoId).not.toBeNull();
    expect(lista.map((t) => `${t.parcelaNumero}/${t.parcelaTotal}`)).toEqual(['1/3', '2/3', '3/3']);
    expect(new Set(lista.map((t) => t.id)).size).toBe(3);
  });
  it('parcelas só valem para despesa', () => {
    expect(montarLancamentos({ ...base, tipo: 'receita', parcelas: 5 }, op)).toHaveLength(1);
  });
  it('no cartão, cada parcela recebe a fatura certa', () => {
    const lista = montarLancamentos({ ...base, data: '2026-12-11', parcelas: 2, contaId: 'nu' }, { ...op, conta: cartao });
    expect(lista.map((t) => t.mesFatura)).toEqual(['2027-01', '2027-02']);
  });
  it('transferência zera a categoria', () => {
    const [t] = montarLancamentos({ ...base, tipo: 'transferencia', categoriaId: 'x', contaId: 'a', contaDestinoId: 'b' }, op);
    expect(t.categoriaId).toBeNull();
    expect(t.contaDestinoId).toBe('b');
  });
  it('recusa entrada inválida', () => {
    expect(() => montarLancamentos({ ...base, valorCentavos: 0 }, op)).toThrow('maior que zero');
  });
});

describe('duplicado', () => {
  const existente = montarLancamentos(base, op)[0];
  it('mesmo valor, categoria, dia e tipo', () => {
    expect(acharDuplicada(base, [existente])?.id).toBe(existente.id);
  });
  it('qualquer diferença não é duplicado', () => {
    expect(acharDuplicada({ ...base, valorCentavos: 10001 }, [existente])).toBeNull();
    expect(acharDuplicada({ ...base, data: '2026-12-28' }, [existente])).toBeNull();
    expect(acharDuplicada({ ...base, categoriaId: 'lazer' }, [existente])).toBeNull();
  });
});

describe('escopo de parcelas', () => {
  const grupo = montarLancamentos({ ...base, parcelas: 4 }, op);
  it('só esta', () => expect(escolherDoGrupo(grupo, grupo[1], 'esta').map((t) => t.parcelaNumero)).toEqual([2]));
  it('esta e as próximas', () => expect(escolherDoGrupo(grupo, grupo[1], 'proximas').map((t) => t.parcelaNumero)).toEqual([2, 3, 4]));
  it('todas', () => expect(escolherDoGrupo(grupo, grupo[2], 'todas').map((t) => t.parcelaNumero)).toEqual([1, 2, 3, 4]));
  it('lançamento sem grupo devolve ele mesmo', () => {
    const solto = montarLancamentos(base, op)[0];
    expect(escolherDoGrupo([], solto, 'todas')).toEqual([solto]);
  });
});

describe('recorrências', () => {
  const rec: Recorrencia = {
    id: 'r1', tipo: 'despesa', valorCentavos: 120000, descricao: 'Aluguel', categoriaId: 'moradia', contaId: 'c1',
    dia: 31, ativa: true, ultimoMes: null, inicioMes: '2026-10',
  };
  it('dia 31 em mês curto cai no último dia', () => {
    expect(dataDaRecorrencia(rec, '2026-11')).toBe('2026-11-30');
    expect(dataDaRecorrencia(rec, '2027-02')).toBe('2027-02-28');
  });
  it('meses pendentes vão do início (ou do último gerado) até o mês atual', () => {
    expect(mesesPendentesDaRecorrencia(rec, hoje)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(mesesPendentesDaRecorrencia({ ...rec, ultimoMes: '2026-11' }, hoje)).toEqual(['2026-12']);
    expect(mesesPendentesDaRecorrencia({ ...rec, ultimoMes: '2026-12' }, hoje)).toEqual([]);
    expect(mesesPendentesDaRecorrencia({ ...rec, ativa: false }, hoje)).toEqual([]);
  });
  it('limita a 12 meses para não despejar anos de uma vez', () => {
    expect(mesesPendentesDaRecorrencia({ ...rec, inicioMes: '2020-01' }, hoje)).toHaveLength(12);
  });
  it('o id é fixo por recorrência e mês (gerar duas vezes não duplica)', () => {
    const a = lancamentoDaRecorrencia(rec, '2026-12', hoje, null, 1);
    const b = lancamentoDaRecorrencia(rec, '2026-12', hoje, null, 2);
    expect(a.id).toBe(b.id);
    expect(a.id).toBe('rec_r1_2026-12');
    expect(a.data).toBe('2026-12-31');
    expect(a.pago).toBe(false); // vence depois de hoje
    const passado: Transacao = lancamentoDaRecorrencia(rec, '2026-11', hoje, null, 1);
    expect(passado.pago).toBe(true);
  });
});

describe('aporte de meta vira lançamento', () => {
  const op = { novoId: () => 'ap1', agora: 1 };

  it('monta despesa já paga, sem categoria, e o aporte com o mesmo id (pra saber o que desfazer)', () => {
    const { transacao, aporte } = lancamentoDoAporte({ metaNome: 'Viagem', valorCentavos: 5000, contaId: 'c1', data: '2026-12-30' }, op);
    expect(transacao).toMatchObject({ id: 'ap1', tipo: 'despesa', valorCentavos: 5000, categoriaId: null, contaId: 'c1', pago: true, data: '2026-12-30' });
    expect(transacao.descricao).toBe('Guardado para Viagem');
    expect(aporte).toEqual({ id: 'ap1', data: '2026-12-30', valorCentavos: 5000, contaId: 'c1' });
  });

  it('guarda a semana do desafio 52, quando informada', () => {
    const { aporte } = lancamentoDoAporte({ metaNome: 'Desafio', valorCentavos: 100, contaId: 'c1', data: '2026-12-30', semana: 3 }, op);
    expect(aporte.semana).toBe(3);
  });

  it('sem conta, o aporte não leva contaId (sem lançamento pra desfazer)', () => {
    const { aporte } = lancamentoDoAporte({ metaNome: 'Viagem', valorCentavos: 100, contaId: null, data: '2026-12-30' }, op);
    expect(aporte.contaId).toBeUndefined();
  });
});
