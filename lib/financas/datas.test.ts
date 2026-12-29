import { describe, expect, it } from 'vitest';
import {
  adicionarDias,
  adicionarMeses,
  adicionarMesesAoMes,
  dataMuitoDistante,
  dataValida,
  diaDaSemana,
  diasNoMes,
  diasRestantesNoMes,
  diferencaDias,
  formatarDataBR,
  hojeSP,
  hojeSemIntl,
  mesAnterior,
  mesCurto,
  mesesEntre,
  nomeDoMes,
  ontemSP,
  proximoMes,
  rotuloDoDia,
  ultimosMeses,
} from './datas';

describe('hoje e ontem em São Paulo', () => {
  it('1h30 UTC ainda é a noite anterior em São Paulo', () => {
    const agora = new Date('2026-12-30T01:30:00Z');
    expect(hojeSP(agora)).toBe('2026-12-29');
    expect(ontemSP(agora)).toBe('2026-12-28');
  });
  it('depois das 3h UTC já é o dia novo', () => {
    expect(hojeSP(new Date('2026-12-30T03:00:00Z'))).toBe('2026-12-30');
  });
  it('virada de ano', () => {
    expect(hojeSP(new Date('2027-01-01T02:59:00Z'))).toBe('2026-12-31');
    expect(ontemSP(new Date('2027-01-01T12:00:00Z'))).toBe('2026-12-31');
  });
  it('o caminho sem Intl dá o mesmo resultado', () => {
    for (const iso of ['2026-12-30T01:30:00Z', '2027-01-01T02:59:00Z', '2026-03-01T02:00:00Z', '2026-06-15T15:00:00Z']) {
      expect(hojeSemIntl(new Date(iso))).toBe(hojeSP(new Date(iso)));
    }
  });
});

describe('aritmética de datas', () => {
  it('dias do mês, incluindo fevereiro bissexto', () => {
    expect(diasNoMes('2026-02')).toBe(28);
    expect(diasNoMes('2028-02')).toBe(29);
    expect(diasNoMes('2026-04')).toBe(30);
    expect(diasNoMes('2026-12')).toBe(31);
  });
  it('dias restantes contam o dia de hoje', () => {
    expect(diasRestantesNoMes('2026-12-29')).toBe(3);
    expect(diasRestantesNoMes('2026-12-31')).toBe(1);
    expect(diasRestantesNoMes('2026-12-01')).toBe(31);
    expect(diasRestantesNoMes('2026-02-28')).toBe(1);
  });
  it('virada de mês e de ano', () => {
    expect(adicionarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(adicionarDias('2026-03-01', -1)).toBe('2026-02-28');
    expect(proximoMes('2026-12')).toBe('2027-01');
    expect(mesAnterior('2027-01')).toBe('2026-12');
    expect(adicionarMesesAoMes('2026-11', 14)).toBe('2028-01');
    expect(adicionarMesesAoMes('2026-01', -13)).toBe('2024-12');
  });
  it('adicionar meses limita ao último dia', () => {
    expect(adicionarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(adicionarMeses('2026-01-31', 2)).toBe('2026-03-31');
    expect(adicionarMeses('2028-01-31', 1)).toBe('2028-02-29');
    expect(adicionarMeses('2026-12-15', 1)).toBe('2027-01-15');
  });
  it('diferença e dia da semana', () => {
    expect(diferencaDias('2026-12-29', '2027-01-02')).toBe(4);
    expect(diferencaDias('2027-01-02', '2026-12-29')).toBe(-4);
    expect(diaDaSemana('2026-12-29')).toBe(2); // terça
  });
  it('meses entre e últimos meses', () => {
    expect(mesesEntre('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(ultimosMeses('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02']);
  });
  it('validação', () => {
    expect(dataValida('2026-02-29')).toBe(false);
    expect(dataValida('2028-02-29')).toBe(true);
    expect(dataValida('2026-13-01')).toBe(false);
    expect(dataValida('26-01-01')).toBe(false);
  });
  it('data muito distante (mais de 1 ano)', () => {
    expect(dataMuitoDistante('2028-12-29', '2026-12-29')).toBe(true);
    expect(dataMuitoDistante('2026-12-29', '2026-12-29')).toBe(false);
    expect(dataMuitoDistante('2027-12-29', '2026-12-29')).toBe(false);
    expect(dataMuitoDistante('2027-12-30', '2026-12-29')).toBe(true);
  });
});

describe('rótulos', () => {
  it('nomes em português', () => {
    expect(nomeDoMes('2026-12')).toBe('dezembro de 2026');
    expect(mesCurto('2026-03')).toBe('mar/26');
    expect(formatarDataBR('2026-12-29')).toBe('29/12/2026');
  });
  it('rótulo do dia', () => {
    expect(rotuloDoDia('2026-12-29', '2026-12-29')).toBe('Hoje');
    expect(rotuloDoDia('2026-12-28', '2026-12-29')).toBe('Ontem');
    expect(rotuloDoDia('2026-12-30', '2026-12-29')).toBe('Amanhã');
    expect(rotuloDoDia('2026-12-25', '2026-12-29')).toBe('sex, 25 dez');
  });
});
