import { describe, expect, it } from 'vitest';
import { hojeEmSaoPaulo, interpretarDataLivre, dataDeChave } from './data';
import { acontecemHoje, afazeresDeHoje, contasDoDia, cuidadosDePets, itensPendentes, lembretesDoDia } from './hoje';

const hoje = hojeEmSaoPaulo(new Date('2026-12-29T15:00:00Z')); // terça, 29/12/2026

describe('data em Brasília', () => {
  it('usa o fuso de São Paulo, não o do aparelho', () => {
    // 02:30 UTC de 30/12 ainda é 29/12 23:30 em Brasília.
    expect(hojeEmSaoPaulo(new Date('2026-12-30T02:30:00Z')).chave).toBe('29/12/2026');
  });
  it('vira o dia às 03:00 UTC (meia-noite em Brasília)', () => {
    expect(hojeEmSaoPaulo(new Date('2026-12-30T02:59:59Z')).chave).toBe('29/12/2026');
    expect(hojeEmSaoPaulo(new Date('2026-12-30T03:00:00Z')).chave).toBe('30/12/2026');
  });
  it('vira o ano', () => {
    expect(hojeEmSaoPaulo(new Date('2027-01-01T02:00:00Z')).chave).toBe('31/12/2026');
    expect(hojeEmSaoPaulo(new Date('2027-01-01T03:00:00Z')).chave).toBe('01/01/2027');
  });
  it('calcula o dia da semana', () => {
    expect(hoje.diaSemana).toBe(2);
    expect(hojeEmSaoPaulo(new Date('2026-12-27T12:00:00Z')).diaSemana).toBe(0);
  });
  it('lê datas digitadas à mão e recusa o resto', () => {
    expect(interpretarDataLivre('07/09', hoje)?.chave).toBe('07/09/2026');
    expect(interpretarDataLivre('7/9/26', hoje)?.chave).toBe('07/09/2026');
    expect(interpretarDataLivre('31-12-2026', hoje)?.chave).toBe('31/12/2026');
    expect(interpretarDataLivre('30/02', hoje)).toBeNull();
    expect(interpretarDataLivre('semana que vem', hoje)).toBeNull();
    expect(interpretarDataLivre('', hoje)).toBeNull();
    expect(dataDeChave('29/12/2026')?.diaSemana).toBe(2);
    expect(dataDeChave('2026-12-29')).toBeNull();
  });
});

const ativ = (o: Partial<Parameters<typeof acontecemHoje>[0]>) => ({
  id: 'a', title: 'T', assignedTo: 'amanda' as const, frequency: 'once' as const, daysOfWeek: [], date: null, completions: {}, ...o,
});

describe('afazeres de hoje', () => {
  it('única só na data certa, diária sempre, semanal no dia da semana', () => {
    expect(acontecemHoje(ativ({ date: '29/12/2026' }), hoje)).toBe(true);
    expect(acontecemHoje(ativ({ date: '28/12/2026' }), hoje)).toBe(false);
    expect(acontecemHoje(ativ({ frequency: 'daily' }), hoje)).toBe(true);
    expect(acontecemHoje(ativ({ frequency: 'weekly', daysOfWeek: [2] }), hoje)).toBe(true);
    expect(acontecemHoje(ativ({ frequency: 'weekly', daysOfWeek: [1, 3] }), hoje)).toBe(false);
  });
  it('só da pessoa, pendentes primeiro, e detecta o que já foi feito hoje', () => {
    const lista = afazeresDeHoje(
      [
        ativ({ id: '1', title: 'Feito', frequency: 'daily', completions: { '2026-12-29': {} } }),
        ativ({ id: '2', title: 'Pendente', frequency: 'daily' }),
        ativ({ id: '3', title: 'De outro', frequency: 'daily', assignedTo: 'lucas' }),
        ativ({ id: '4', title: 'Sem dono', frequency: 'daily', assignedTo: null }),
      ],
      'amanda',
      hoje
    );
    expect(lista.map((x) => [x.id, x.feito])).toEqual([['2', false], ['1', true]]);
  });
  it('conclusão de ontem não vale para hoje', () => {
    const l = afazeresDeHoje([ativ({ frequency: 'daily', completions: { '2026-12-28': {} } })], 'amanda', hoje);
    expect(l[0].feito).toBe(false);
  });
});

describe('lembretes do dia', () => {
  const l = (id: string, date: string, completed = false) => ({ id, subject: id, date, completed });
  it('separa atrasados e de hoje, ignora futuros, concluídos e datas ilegíveis', () => {
    const r = lembretesDoDia(
      [l('hoje', '29/12'), l('ontem', '28/12/2026'), l('antigo', '01/12'), l('amanha', '30/12'), l('feito', '29/12', true), l('texto', 'sexta')],
      hoje
    );
    expect(r.map((x) => [x.id, x.situacao])).toEqual([['antigo', 'atrasado'], ['ontem', 'atrasado'], ['hoje', 'hoje']]);
  });
  it('na virada do dia o lembrete de hoje passa a atrasado', () => {
    const amanha = hojeEmSaoPaulo(new Date('2026-12-30T03:00:00Z'));
    expect(lembretesDoDia([l('x', '29/12')], amanha)[0].situacao).toBe('atrasado');
  });
});

describe('pets, compras e contas', () => {
  it('cuidados só com a data de hoje', () => {
    const r = cuidadosDePets(
      [{ id: 'p', name: 'Arya', notes: [{ id: '1', subject: 'Vermífugo', date: '29/12/2026' }, { id: '2', subject: 'Banho', date: '30/12' }] }, { id: 'q', name: 'Nico' }],
      hoje
    );
    expect(r).toEqual([{ petId: 'p', pet: 'Arya', notaId: '1', assunto: 'Vermífugo' }]);
  });
  it('conta itens pendentes', () => {
    expect(itensPendentes([{ collected: true }, { collected: false }, {}])).toBe(2);
  });
  it('contas que vencem hoje ou já venceram', () => {
    const r = contasDoDia(
      [
        { id: 'a', descricao: 'Luz', vencimento: '29/12/2026', valorCentavos: 100 },
        { id: 'b', descricao: 'Água', vencimento: '20/12/2026', valorCentavos: 100 },
        { id: 'c', descricao: 'Net', vencimento: '05/01/2027', valorCentavos: 100 },
      ],
      hoje
    );
    expect(r.map((x) => [x.id, x.atrasada])).toEqual([['b', true], ['a', false]]);
  });
});
