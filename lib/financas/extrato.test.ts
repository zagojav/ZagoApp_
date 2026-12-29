import { describe, expect, it } from 'vitest';
import { agruparPorDia, FILTROS_VAZIOS, haFiltros, normalizarTexto, ordenarPlanilha, passaNosFiltros, totaisDoExtrato, valorComSinal } from './extrato';
import { categoriasIniciais } from './categoriasPadrao';
import type { Conta, Transacao } from './tipos';

const categorias = categoriasIniciais();
const contas: Conta[] = [
  { id: 'c1', nome: 'Nubank', tipo: 'corrente', saldoInicialCentavos: 0, saldoCentavos: 0, diaFechamento: null, diaVencimento: null, limiteCentavos: null, arquivada: false, criadoEm: 0 },
  { id: 'c2', nome: 'Carteira', tipo: 'dinheiro', saldoInicialCentavos: 0, saldoCentavos: 0, diaFechamento: null, diaVencimento: null, limiteCentavos: null, arquivada: false, criadoEm: 0 },
];

function t(p: Partial<Transacao> & { id: string }): Transacao {
  return {
    tipo: 'despesa', valorCentavos: 1000, data: '2026-12-10', descricao: '', categoriaId: 'mercado', contaId: 'c1', contaDestinoId: null,
    pago: true, pagoEm: null, parcelaGrupoId: null, parcelaNumero: null, parcelaTotal: null, recorrenciaId: null, mesFatura: null, criadoEm: 0, ...p,
  };
}

const lista = [
  t({ id: 'a', descricao: 'Pão e leite', data: '2026-12-10', valorCentavos: 1250 }),
  t({ id: 'b', tipo: 'receita', categoriaId: 'salario', descricao: 'Pagamento', data: '2026-12-10', valorCentavos: 500000, contaId: 'c1' }),
  t({ id: 'c', descricao: 'Consulta', categoriaId: 'saude', data: '2026-12-08', valorCentavos: 15000, contaId: 'c2', pago: false }),
  t({ id: 'd', tipo: 'transferencia', categoriaId: null, descricao: 'Guardar', data: '2026-12-08', valorCentavos: 20000, contaDestinoId: 'c2' }),
];

describe('filtros', () => {
  const f = (p: Partial<typeof FILTROS_VAZIOS>) => lista.filter((x) => passaNosFiltros(x, { ...FILTROS_VAZIOS, ...p }, categorias, contas)).map((x) => x.id);
  it('sem filtro passa tudo', () => expect(f({})).toEqual(['a', 'b', 'c', 'd']));
  it('por tipo', () => expect(f({ tipo: 'receita' })).toEqual(['b']));
  it('por categoria', () => expect(f({ categoriaId: 'saude' })).toEqual(['c']));
  it('por conta (inclui destino de transferência)', () => expect(f({ contaId: 'c2' })).toEqual(['c', 'd']));
  it('pago e pendente', () => {
    expect(f({ situacao: 'pendente' })).toEqual(['c']);
    expect(f({ situacao: 'pago' })).toEqual(['a', 'b', 'd']);
  });
  it('busca ignora acento e maiúscula, e acha por categoria, conta e valor', () => {
    expect(f({ busca: 'SAUDE' })).toEqual(['c']);
    expect(f({ busca: 'pao' })).toEqual(['a']);
    expect(f({ busca: 'nubank' })).toEqual(['a', 'b', 'd']);
    expect(f({ busca: '12,50' })).toEqual(['a']);
  });
  it('filtros combinados', () => expect(f({ contaId: 'c1', tipo: 'despesa' })).toEqual(['a']));
  it('haFiltros', () => {
    expect(haFiltros(FILTROS_VAZIOS)).toBe(false);
    expect(haFiltros({ ...FILTROS_VAZIOS, busca: ' x ' })).toBe(true);
    expect(normalizarTexto('Saúde ')).toBe('saude');
  });
});

describe('totais e agrupamento', () => {
  it('totais do filtro ignoram transferência', () => {
    expect(totaisDoExtrato(lista)).toEqual({ entrou: 500000, saiu: 16250, saldo: 483750, quantidade: 4 });
    expect(valorComSinal(lista[3])).toBe(0);
  });
  it('agrupa por dia com saldo do dia, do mais novo ao mais antigo', () => {
    const itens = agruparPorDia(lista);
    expect(itens.map((i) => i.chave)).toEqual(['dia:2026-12-10', 'tx:b', 'tx:a', 'dia:2026-12-08', 'tx:d', 'tx:c']);
    const dias = itens.filter((i) => i.tipo === 'dia');
    expect(dias.map((d) => (d.tipo === 'dia' ? d.saldoDoDia : 0))).toEqual([500000 - 1250, -15000]);
  });
  it('chaves são únicas e estáveis', () => {
    const a = agruparPorDia(lista).map((i) => i.chave);
    const b = agruparPorDia([...lista].reverse()).map((i) => i.chave);
    expect(new Set(a).size).toBe(a.length);
    expect(b).toEqual(a);
  });
});

describe('planilha', () => {
  const ids = (col: Parameters<typeof ordenarPlanilha>[1], dir: 'asc' | 'desc') => ordenarPlanilha(lista, col, dir, categorias, contas).map((x) => x.id);
  it('por valor (com sinal)', () => {
    expect(ids('valor', 'asc')).toEqual(['c', 'a', 'd', 'b']);
    expect(ids('valor', 'desc')).toEqual(['b', 'd', 'a', 'c']);
  });
  it('por data', () => {
    expect(ids('data', 'asc').slice(0, 2).sort()).toEqual(['c', 'd']);
    expect(ids('data', 'desc')[3]).not.toBe('a');
  });
  it('por descrição e por categoria', () => {
    expect(ids('descricao', 'asc')).toEqual(['c', 'd', 'b', 'a']);
    expect(ids('categoria', 'asc')[0]).toBe('d'); // sem categoria vem primeiro
  });
  it('por conta', () => expect(ids('conta', 'asc')[0]).toBe('c'));
});
