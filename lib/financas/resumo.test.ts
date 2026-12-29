import { describe, expect, it } from 'vitest';
import { aplicarDelta, calcularResumoDe, efeitosDaTransacao, planejarEscrita, sobrouNoMes } from './resumo';
import type { ResumoMensal, Transacao } from './tipos';

let seq = 0;
function tx(p: Partial<Transacao>): Transacao {
  seq += 1;
  return {
    id: p.id ?? `t${seq}`,
    tipo: 'despesa',
    valorCentavos: 1000,
    data: '2026-12-10',
    descricao: '',
    categoriaId: 'mercado',
    contaId: 'c1',
    contaDestinoId: null,
    pago: true,
    pagoEm: null,
    parcelaGrupoId: null,
    parcelaNumero: null,
    parcelaTotal: null,
    recorrenciaId: null,
    mesFatura: null,
    criadoEm: 0,
    ...p,
  };
}

describe('efeito de um lançamento', () => {
  it('despesa paga: soma em saiu, categoria e baixa a conta', () => {
    const ef = efeitosDaTransacao(tx({ valorCentavos: 2500 }));
    expect(ef.resumos['2026-12']).toEqual({ entrou: 0, saiu: 2500, aReceber: 0, aPagar: 0, porCategoria: { mercado: 2500 } });
    expect(ef.contas).toEqual({ c1: -2500 });
    expect(ef.usos).toEqual({ mercado: 1 });
  });
  it('despesa pendente: só a pagar, não mexe na conta', () => {
    const ef = efeitosDaTransacao(tx({ pago: false, valorCentavos: 900 }));
    expect(ef.resumos['2026-12']).toMatchObject({ aPagar: 900, saiu: 0, porCategoria: {} });
    expect(ef.contas).toEqual({});
  });
  it('receita paga e pendente', () => {
    expect(efeitosDaTransacao(tx({ tipo: 'receita', categoriaId: 'salario', valorCentavos: 500000 })).resumos['2026-12'].entrou).toBe(500000);
    expect(efeitosDaTransacao(tx({ tipo: 'receita', pago: false, valorCentavos: 700 })).resumos['2026-12'].aReceber).toBe(700);
  });
  it('transferência não é gasto nem ganho, só move entre contas', () => {
    const ef = efeitosDaTransacao(tx({ tipo: 'transferencia', categoriaId: null, contaDestinoId: 'c2', valorCentavos: 4000 }));
    expect(ef.resumos).toEqual({});
    expect(ef.contas).toEqual({ c1: -4000, c2: 4000 });
  });
  it('valor negativo ou quebrado é recusado', () => {
    expect(() => efeitosDaTransacao(tx({ valorCentavos: -1 }))).toThrow();
    expect(() => efeitosDaTransacao(tx({ valorCentavos: 1.5 }))).toThrow();
  });
});

describe('criar, editar e excluir mantêm a soma ao centavo', () => {
  it('criar e depois excluir volta a zero', () => {
    const t = tx({ valorCentavos: 12345 });
    const criar = planejarEscrita({ inserir: [t] });
    const excluir = planejarEscrita({ remover: [t] });
    let r: ResumoMensal | undefined = aplicarDelta(undefined, criar.efeitos.resumos['2026-12']);
    expect(r.saiu).toBe(12345);
    r = aplicarDelta(r, excluir.efeitos.resumos['2026-12']);
    expect(r).toEqual({ entrou: 0, saiu: 0, aReceber: 0, aPagar: 0, porCategoria: {} });
    expect(excluir.apagar).toEqual([t.id]);
  });

  it('editar valor e categoria no mesmo mês', () => {
    const antigo = tx({ id: 'a', valorCentavos: 1000, categoriaId: 'mercado' });
    const novo = { ...antigo, valorCentavos: 1750, categoriaId: 'lazer' };
    const plano = planejarEscrita({ remover: [antigo], inserir: [novo] });
    expect(plano.apagar).toEqual([]);
    expect(plano.gravar).toEqual([novo]);
    expect(plano.efeitos.resumos['2026-12']).toEqual({ entrou: 0, saiu: 750, aReceber: 0, aPagar: 0, porCategoria: { mercado: -1000, lazer: 1750 } });
    expect(plano.efeitos.contas).toEqual({ c1: -750 });
    expect(plano.efeitos.usos).toEqual({ mercado: -1, lazer: 1 });
  });

  it('editar a data para outro mês move o valor entre os dois resumos', () => {
    const antigo = tx({ id: 'a', valorCentavos: 3000, data: '2026-12-30' });
    const novo = { ...antigo, data: '2027-01-02' };
    const ef = planejarEscrita({ remover: [antigo], inserir: [novo] }).efeitos;
    expect(ef.resumos['2026-12'].saiu).toBe(-3000);
    expect(ef.resumos['2027-01'].saiu).toBe(3000);
    expect(ef.contas).toEqual({}); // a conta não muda: o valor é o mesmo
  });

  it('marcar como pago move de "a pagar" para "saiu" e baixa a conta', () => {
    const pendente = tx({ id: 'a', pago: false, valorCentavos: 8000 });
    const pago = { ...pendente, pago: true };
    const ef = planejarEscrita({ remover: [pendente], inserir: [pago] }).efeitos;
    expect(ef.resumos['2026-12']).toMatchObject({ aPagar: -8000, saiu: 8000 });
    expect(ef.contas).toEqual({ c1: -8000 });
  });

  it('compra parcelada em 3 meses cria 3 resumos', () => {
    const grupo = [tx({ valorCentavos: 3333, data: '2026-12-31' }), tx({ valorCentavos: 3333, data: '2027-01-31' }), tx({ valorCentavos: 3334, data: '2027-02-28' })];
    const ef = planejarEscrita({ inserir: grupo }).efeitos;
    expect(Object.keys(ef.resumos).sort()).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(ef.contas).toEqual({ c1: -10000 });
    expect(ef.usos).toEqual({ mercado: 3 });
  });

  it('sequência aleatória de operações bate com o cálculo do zero (centavo a centavo)', () => {
    // Gerador simples e determinístico.
    let s = 12345;
    const rnd = (n: number) => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      return s % n;
    };
    const meses = ['2026-10', '2026-11', '2026-12'];
    const cats = ['mercado', 'lazer', 'salario', 'moradia'];
    const base: Transacao[] = [];
    const resumos: Record<string, ResumoMensal | undefined> = {};
    const contas: Record<string, number> = {};

    const aplicar = (plano: ReturnType<typeof planejarEscrita>) => {
      for (const [mes, d] of Object.entries(plano.efeitos.resumos)) resumos[mes] = aplicarDelta(resumos[mes], d);
      for (const [id, v] of Object.entries(plano.efeitos.contas)) contas[id] = (contas[id] ?? 0) + v;
    };

    for (let i = 0; i < 400; i++) {
      const op = rnd(3);
      if (op === 0 || base.length === 0) {
        const t = tx({
          valorCentavos: 1 + rnd(99999),
          data: `${meses[rnd(3)]}-${String(1 + rnd(28)).padStart(2, '0')}`,
          tipo: rnd(4) === 0 ? 'receita' : 'despesa',
          categoriaId: cats[rnd(4)],
          pago: rnd(5) !== 0,
          contaId: rnd(2) ? 'c1' : 'c2',
        });
        base.push(t);
        aplicar(planejarEscrita({ inserir: [t] }));
      } else if (op === 1) {
        const idx = rnd(base.length);
        const antigo = base[idx];
        const novo = { ...antigo, valorCentavos: 1 + rnd(99999), data: `${meses[rnd(3)]}-15`, categoriaId: cats[rnd(4)], pago: rnd(2) === 0 };
        base[idx] = novo;
        aplicar(planejarEscrita({ remover: [antigo], inserir: [novo] }));
      } else {
        const idx = rnd(base.length);
        const [antigo] = base.splice(idx, 1);
        aplicar(planejarEscrita({ remover: [antigo] }));
      }
    }

    for (const mes of meses) {
      const esperado = calcularResumoDe(base, mes);
      const real = resumos[mes] ?? { entrou: 0, saiu: 0, aReceber: 0, aPagar: 0, porCategoria: {} };
      expect(real).toEqual(esperado);
      // A soma por categoria fecha com "saiu".
      expect(Object.values(real.porCategoria).reduce((a, b) => a + b, 0)).toBe(real.saiu);
    }
    // Saldo das contas = soma de tudo que está pago.
    const esperadoC1 = base.filter((t) => t.pago && t.contaId === 'c1').reduce((s, t) => s + (t.tipo === 'receita' ? t.valorCentavos : -t.valorCentavos), 0);
    expect(contas.c1 ?? 0).toBe(esperadoC1);
  });
});

describe('sobrou no mês', () => {
  it('entrou menos saiu, podendo ser negativo', () => {
    expect(sobrouNoMes({ entrou: 5000, saiu: 3000, aReceber: 0, aPagar: 0, porCategoria: {} })).toBe(2000);
    expect(sobrouNoMes({ entrou: 1000, saiu: 3000, aReceber: 0, aPagar: 0, porCategoria: {} })).toBe(-2000);
  });
});
