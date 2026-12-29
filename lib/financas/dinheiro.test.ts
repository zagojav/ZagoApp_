import { afterEach, describe, expect, it } from 'vitest';
import {
  _forcarFormatacaoManual,
  aplicarPercentual,
  centavosDosDigitos,
  digitar,
  dividirParcelas,
  formatarBRL,
  formatarComSinal,
  formatarCompacto,
  formatarNumero,
  parseCentavos,
  percentual,
} from './dinheiro';

describe('parseCentavos', () => {
  it.each([
    ['12,90', 1290],
    ['R$ 1.234,56', 123456],
    ['R$1.234,56', 123456],
    ['1234,56', 123456],
    ['1.234', 123400],
    ['1.234.567', 123456700],
    ['12', 1200],
    ['12,5', 1250],
    ['12.5', 1250],
    ['12.50', 1250],
    ['0,05', 5],
    [',50', 50],
    ['0', 0],
    ['  7,00  ', 700],
    ['-12,90', -1290],
  ])('"%s" -> %i', (entrada, esperado) => {
    expect(parseCentavos(entrada)).toBe(esperado);
  });

  it.each(['', 'abc', '12,999', '1,2,3', '12,5x', '1.23.4', 'R$', '99999999999999'])('rejeita "%s"', (entrada) => {
    expect(parseCentavos(entrada)).toBeNull();
  });

  it('nunca produz decimais', () => {
    for (const s of ['0,1', '0,2', '19,99', '1.000,01']) expect(Number.isInteger(parseCentavos(s))).toBe(true);
  });
});

describe('máscara do teclado', () => {
  it('acumula dígitos como centavos', () => {
    let d = '';
    for (const t of ['1', '2', '9', '0']) d = digitar(d, t);
    expect(centavosDosDigitos(d)).toBe(1290);
  });
  it('apagar e limpar', () => {
    expect(digitar('129', 'apagar')).toBe('12');
    expect(digitar('', 'apagar')).toBe('');
    expect(digitar('129', 'limpar')).toBe('');
  });
  it('zeros à esquerda não valem e o limite de 11 dígitos é respeitado', () => {
    expect(digitar('', '0')).toBe('');
    expect(centavosDosDigitos('000123')).toBe(123);
    expect(digitar('99999999999', '1')).toBe('99999999999');
  });
});

describe('formatarBRL', () => {
  afterEach(() => _forcarFormatacaoManual(false));

  it.each([
    [123456, 'R$ 1.234,56'],
    [0, 'R$ 0,00'],
    [5, 'R$ 0,05'],
    [100, 'R$ 1,00'],
    [100000000, 'R$ 1.000.000,00'],
    [-1290, '−R$ 12,90'],
  ])('%i -> %s (Intl)', (c, esperado) => {
    expect(formatarBRL(c)).toBe(esperado);
  });

  it('o caminho manual dá o mesmo resultado que o Intl', () => {
    const valores = [0, 1, 99, 100, 1290, 123456, 99999999999, -5000, -123456];
    const comIntl = valores.map(formatarBRL);
    _forcarFormatacaoManual(true);
    expect(valores.map(formatarBRL)).toEqual(comIntl);
  });

  it('valor quebrado ou inválido não explode', () => {
    expect(formatarBRL(NaN)).toBe('R$ 0,00');
    expect(formatarBRL(10.4)).toBe('R$ 0,10');
  });

  it('sinal explícito e variações', () => {
    expect(formatarComSinal(1000, 'receita')).toBe('+R$ 10,00');
    expect(formatarComSinal(1000, 'despesa')).toBe('−R$ 10,00');
    expect(formatarNumero(123456)).toBe('1.234,56');
    expect(formatarCompacto(123456)).toBe('R$ 1,2 mil');
    expect(formatarCompacto(1500000)).toBe('R$ 15 mil');
    expect(formatarCompacto(5000)).toBe('R$ 50');
    expect(formatarCompacto(250000000)).toBe('R$ 2,5 mi');
  });
});

describe('dividirParcelas', () => {
  it('resto vai na última', () => {
    expect(dividirParcelas(10000, 3)).toEqual([3333, 3333, 3334]);
    expect(dividirParcelas(100, 1)).toEqual([100]);
    expect(dividirParcelas(1, 3)).toEqual([0, 0, 1]);
  });
  it('a soma é sempre o total, ao centavo', () => {
    for (let total = 1; total < 3000; total += 37) {
      for (let n = 1; n <= 24; n++) {
        const p = dividirParcelas(total, n);
        expect(p.reduce((a, b) => a + b, 0)).toBe(total);
        expect(p).toHaveLength(n);
      }
    }
  });
  it('entradas inválidas', () => {
    expect(() => dividirParcelas(100, 0)).toThrow();
    expect(() => dividirParcelas(10.5, 2)).toThrow();
  });
});

describe('percentuais', () => {
  it('percentual e aplicarPercentual', () => {
    expect(percentual(80, 100)).toBe(80);
    expect(percentual(1, 0)).toBe(0);
    expect(aplicarPercentual(1000, 33)).toBe(330);
    expect(aplicarPercentual(5, 50)).toBe(3);
  });
});
