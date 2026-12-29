import { describe, expect, it } from 'vitest';
import {
  aporteParaMeta,
  baseParaGastar,
  distribuirProporcional,
  dividir503020,
  mesesParaMeta,
  mesPrevisto,
  pagueSePrimeiro,
  podeGastarPorDia,
  reservaDeEmergencia,
  simularDividas,
  sugerirOrcamentos,
  totalDoDesafio52,
  valorDaSemana,
} from './calculos';
import { categoriasIniciais } from './categoriasPadrao';

describe('pode gastar por dia', () => {
  it('divide pelos dias restantes contando hoje', () => {
    expect(podeGastarPorDia(30000, '2026-12-29')).toBe(10000); // 3 dias: 29, 30, 31
    expect(podeGastarPorDia(100000, '2026-12-01')).toBe(Math.floor(100000 / 31));
  });
  it('arredonda para baixo (nunca promete mais do que tem)', () => {
    expect(podeGastarPorDia(100, '2026-12-29')).toBe(33);
  });
  it('nunca é negativo', () => {
    expect(podeGastarPorDia(-5000, '2026-12-10')).toBe(0);
    expect(podeGastarPorDia(0, '2026-12-31')).toBe(0);
  });
  it('último dia do mês: tudo que resta é de hoje', () => {
    expect(podeGastarPorDia(4567, '2026-12-31')).toBe(4567);
  });
  it('base: sobrou menos o que ainda vai sair, limitado pelo orçamento restante', () => {
    expect(baseParaGastar({ sobrouCentavos: 100000, aPagarCentavos: 30000, orcamentoRestanteCentavos: null })).toBe(70000);
    expect(baseParaGastar({ sobrouCentavos: 100000, aPagarCentavos: 0, orcamentoRestanteCentavos: 40000 })).toBe(40000);
    expect(baseParaGastar({ sobrouCentavos: 10000, aPagarCentavos: 0, orcamentoRestanteCentavos: 40000 })).toBe(10000);
  });
});

describe('simulador de dívidas', () => {
  const dividas = [
    { id: 'cartao', saldoCentavos: 200000, taxaMensalPct: 12, minimoCentavos: 20000 },
    { id: 'loja', saldoCentavos: 50000, taxaMensalPct: 4, minimoCentavos: 5000 },
    { id: 'carro', saldoCentavos: 800000, taxaMensalPct: 2, minimoCentavos: 40000 },
  ];

  it('quita tudo e a avalanche paga menos juros que a bola de neve', () => {
    const neve = simularDividas(dividas, 30000, 'bola-de-neve');
    const aval = simularDividas(dividas, 30000, 'avalanche');
    expect(neve.viavel).toBe(true);
    expect(aval.viavel).toBe(true);
    expect(aval.jurosTotaisCentavos).toBeLessThanOrEqual(neve.jurosTotaisCentavos);
    expect(aval.meses).toBeLessThanOrEqual(neve.meses);
    expect(neve.quitadoNoMes).toHaveLength(3);
  });

  it('a bola de neve quita primeiro a menor dívida', () => {
    const neve = simularDividas(dividas, 30000, 'bola-de-neve');
    expect(neve.quitadoNoMes[0].id).toBe('loja');
  });

  it('a avalanche prioriza os juros mais altos', () => {
    const aval = simularDividas(dividas, 30000, 'avalanche');
    const mesCartao = aval.quitadoNoMes.find((q) => q.id === 'cartao')!.mes;
    const mesLoja = aval.quitadoNoMes.find((q) => q.id === 'loja')!.mes;
    expect(mesCartao).toBeLessThanOrEqual(mesLoja + 12);
  });

  it('uma dívida só: conta bate com a fórmula simples', () => {
    // 1000 reais, 0% de juros, 250 por mês = 4 meses, 0 de juros
    const r = simularDividas([{ id: 'a', saldoCentavos: 100000, taxaMensalPct: 0, minimoCentavos: 25000 }], 0, 'avalanche');
    expect(r).toMatchObject({ viavel: true, meses: 4, jurosTotaisCentavos: 0 });
  });

  it('com juros: R$ 1.000 a 10% ao mês pagando R$ 500 por mês', () => {
    const r = simularDividas([{ id: 'a', saldoCentavos: 100000, taxaMensalPct: 10, minimoCentavos: 50000 }], 0, 'bola-de-neve');
    // mês 1: 1000 + 100 = 1100 - 500 = 600; mês 2: 660 - 500 = 160; mês 3: 176 - 176 = 0
    expect(r.meses).toBe(3);
    expect(r.jurosTotaisCentavos).toBe(10000 + 6000 + 1600);
  });

  it('pagamento que não cobre os juros é inviável', () => {
    const r = simularDividas([{ id: 'a', saldoCentavos: 1000000, taxaMensalPct: 10, minimoCentavos: 5000 }], 0, 'avalanche');
    expect(r.viavel).toBe(false);
  });

  it('o extra encurta o prazo', () => {
    const sem = simularDividas(dividas, 20000, 'avalanche');
    const com = simularDividas(dividas, 50000, 'avalanche');
    expect(com.meses).toBeLessThan(sem.meses);
    expect(com.jurosTotaisCentavos).toBeLessThan(sem.jurosTotaisCentavos);
  });

  it('sem dívidas, nada a fazer', () => {
    expect(simularDividas([], 1000, 'avalanche')).toEqual({ viavel: true, meses: 0, jurosTotaisCentavos: 0, quitadoNoMes: [] });
  });
});

describe('metas', () => {
  it('guardando X por mês chega em N meses', () => {
    expect(mesesParaMeta({ alvoCentavos: 120000, guardadoCentavos: 20000, aporteMensalCentavos: 25000 })).toBe(4);
    expect(mesesParaMeta({ alvoCentavos: 100000, guardadoCentavos: 0, aporteMensalCentavos: 30000 })).toBe(4); // arredonda para cima
    expect(mesesParaMeta({ alvoCentavos: 100000, guardadoCentavos: 100000, aporteMensalCentavos: 0 })).toBe(0);
    expect(mesesParaMeta({ alvoCentavos: 100000, guardadoCentavos: 0, aporteMensalCentavos: 0 })).toBeNull();
  });
  it('quanto guardar por mês para um prazo', () => {
    expect(aporteParaMeta({ alvoCentavos: 120000, guardadoCentavos: 0, meses: 12 })).toBe(10000);
    expect(aporteParaMeta({ alvoCentavos: 100, guardadoCentavos: 0, meses: 3 })).toBe(34);
    expect(aporteParaMeta({ alvoCentavos: 100, guardadoCentavos: 500, meses: 3 })).toBe(0);
  });
  it('mês previsto', () => {
    expect(mesPrevisto('2026-12-29', 4)).toBe('2027-04');
  });
  it('reserva de emergência em meses de gastos fixos', () => {
    expect(reservaDeEmergencia(300000)).toBe(1800000);
    expect(reservaDeEmergencia(300000, 3)).toBe(900000);
  });
  it('desafio 52 semanas', () => {
    expect(valorDaSemana(10, 100)).toBe(1000);
    expect(totalDoDesafio52(100)).toBe(137800); // R$ 1.378,00
  });
});

describe('métodos de planejamento', () => {
  const renda = 400000;
  const categorias = categoriasIniciais();
  const soma = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

  it('50/30/20 soma a renda', () => {
    const d = dividir503020(renda);
    expect(d).toEqual({ necessidadesCentavos: 200000, desejosCentavos: 120000, guardarCentavos: 80000 });
    const odd = dividir503020(100001);
    expect(odd.necessidadesCentavos + odd.desejosCentavos + odd.guardarCentavos).toBe(100001);
  });
  it('pague-se primeiro', () => {
    expect(pagueSePrimeiro(renda, 10)).toEqual({ guardarCentavos: 40000, restanteCentavos: 360000 });
  });
  it('distribuir proporcional não perde centavo', () => {
    const r = distribuirProporcional(10001, { a: 1, b: 1, c: 1 });
    expect(soma(r)).toBe(10001);
    expect(distribuirProporcional(100, {})).toEqual({});
  });
  it('sugestões: 50/30/20 usa 80% da renda, envelopes 90%, pague-se primeiro o resto, base zero 100%', () => {
    expect(soma(sugerirOrcamentos({ metodo: '50-30-20', rendaCentavos: renda, categorias }))).toBe(320000);
    expect(soma(sugerirOrcamentos({ metodo: 'envelopes', rendaCentavos: renda, categorias }))).toBe(360000);
    expect(soma(sugerirOrcamentos({ metodo: 'pague-se-primeiro', rendaCentavos: renda, categorias, paguePrimeiroPct: 20 }))).toBe(320000);
    expect(soma(sugerirOrcamentos({ metodo: 'base-zero', rendaCentavos: renda, categorias }))).toBe(renda);
  });
  it('só sugere para categorias de despesa e nunca valor negativo', () => {
    const r = sugerirOrcamentos({ metodo: 'base-zero', rendaCentavos: renda, categorias });
    expect(r.salario).toBeUndefined();
    expect(Object.values(r).every((v) => v > 0)).toBe(true);
  });
  it('o histórico do mês anterior orienta a divisão', () => {
    const r = sugerirOrcamentos({
      metodo: 'base-zero',
      rendaCentavos: 100000,
      categorias,
      gastoAnterior: { mercado: 75000, lazer: 25000 },
    });
    expect(r.mercado).toBe(75000);
    expect(r.lazer).toBe(25000);
  });
  it('sem renda não sugere nada', () => {
    expect(sugerirOrcamentos({ metodo: 'envelopes', rendaCentavos: 0, categorias })).toEqual({});
  });
});
