import { describe, expect, it } from 'vitest';
import { gerarAlertas, metaAtrasada, projecaoDeSaidas, type EntradaAlertas } from './alertas';
import { categoriasIniciais } from './categoriasPadrao';
import type { Meta, ResumoMensal, Transacao } from './tipos';

const vazio: ResumoMensal = { entrou: 0, saiu: 0, aReceber: 0, aPagar: 0, porCategoria: {} };
const hoje = '2026-12-15';

function entrada(p: Partial<EntradaAlertas> = {}): EntradaAlertas {
  return {
    hoje,
    mes: '2026-12',
    resumo: vazio,
    orcamentos: [],
    categorias: categoriasIniciais(),
    pendentes: [],
    metas: [],
    dispensados: {},
    ...p,
  };
}

function conta(data: string, valor = 10000, tipo: Transacao['tipo'] = 'despesa'): Transacao {
  return {
    id: data + valor, tipo, valorCentavos: valor, data, descricao: '', categoriaId: 'moradia', contaId: null, contaDestinoId: null,
    pago: false, pagoEm: null, parcelaGrupoId: null, parcelaNumero: null, parcelaTotal: null, recorrenciaId: null, mesFatura: null, criadoEm: 0,
  };
}

describe('orçamento 80% e 100%', () => {
  const orc = [{ id: 'mercado', categoriaId: 'mercado', limiteCentavos: 100000 }];
  it('abaixo de 80%: nada', () => {
    expect(gerarAlertas(entrada({ orcamentos: orc, resumo: { ...vazio, porCategoria: { mercado: 79999 } } }))).toEqual([]);
  });
  it('80% ou mais: atenção', () => {
    const [a] = gerarAlertas(entrada({ orcamentos: orc, resumo: { ...vazio, porCategoria: { mercado: 80000 } } }));
    expect(a).toMatchObject({ id: 'orc80:mercado', nivel: 'atencao' });
  });
  it('100% ou mais: urgente e só o de 100 (não os dois)', () => {
    const r = gerarAlertas(entrada({ orcamentos: orc, resumo: { ...vazio, porCategoria: { mercado: 100000 } } }));
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ id: 'orc100:mercado', nivel: 'urgente' });
  });
  it('limite zero é ignorado', () => {
    expect(gerarAlertas(entrada({ orcamentos: [{ id: 'mercado', categoriaId: 'mercado', limiteCentavos: 0 }], resumo: { ...vazio, porCategoria: { mercado: 5 } } }))).toEqual([]);
  });
});

describe('contas vencendo', () => {
  it('em até 3 dias', () => {
    const r = gerarAlertas(entrada({ pendentes: [conta('2026-12-18'), conta('2026-12-19')] }));
    expect(r.map((a) => a.id)).toEqual(['conta-vencendo']);
    expect(r[0].titulo).toContain('1 conta');
    expect(r[0].texto).toContain('R$ 100,00');
  });
  it('hoje conta', () => {
    expect(gerarAlertas(entrada({ pendentes: [conta(hoje)] })).map((a) => a.id)).toEqual(['conta-vencendo']);
  });
  it('atrasada é urgente', () => {
    const r = gerarAlertas(entrada({ pendentes: [conta('2026-12-10'), conta('2026-12-11')] }));
    expect(r[0]).toMatchObject({ id: 'conta-atrasada', nivel: 'urgente', titulo: '2 contas atrasadas' });
  });
  it('receita a receber não é conta a pagar', () => {
    expect(gerarAlertas(entrada({ pendentes: [conta('2026-12-16', 5000, 'receita')] }))).toEqual([]);
  });
});

describe('categoria acima do mês anterior', () => {
  it('20% e R$ 50 a mais', () => {
    const r = gerarAlertas(entrada({ resumo: { ...vazio, porCategoria: { lazer: 30000 } }, resumoAnterior: { ...vazio, porCategoria: { lazer: 20000 } } }));
    expect(r.map((a) => a.id)).toEqual(['acima:lazer']);
  });
  it('diferença pequena não alerta', () => {
    expect(gerarAlertas(entrada({ resumo: { ...vazio, porCategoria: { lazer: 21000 } }, resumoAnterior: { ...vazio, porCategoria: { lazer: 20000 } } }))).toEqual([]);
    expect(gerarAlertas(entrada({ resumo: { ...vazio, porCategoria: { lazer: 2500 } }, resumoAnterior: { ...vazio, porCategoria: { lazer: 1000 } } }))).toEqual([]);
  });
  it('sem gasto no mês anterior não compara', () => {
    expect(gerarAlertas(entrada({ resumo: { ...vazio, porCategoria: { lazer: 90000 } }, resumoAnterior: vazio }))).toEqual([]);
  });
});

describe('meta atrasada', () => {
  const meta: Meta = {
    id: 'm', nome: 'Viagem', tipo: 'viagem', alvoCentavos: 120000, guardadoCentavos: 0, prazo: '2027-01-01',
    criadaEm: '2026-01-01', baseSemanalCentavos: null, aportes: [],
  };
  it('a meio do prazo com nada guardado está atrasada', () => {
    expect(metaAtrasada(meta, '2026-07-02')).toBe(true);
  });
  it('em dia, não', () => {
    expect(metaAtrasada({ ...meta, guardadoCentavos: 70000 }, '2026-07-02')).toBe(false);
  });
  it('sem prazo ou já concluída, não', () => {
    expect(metaAtrasada({ ...meta, prazo: null }, hoje)).toBe(false);
    expect(metaAtrasada({ ...meta, guardadoCentavos: 120000 }, hoje)).toBe(false);
  });
  it('prazo vencido e não concluída: atrasada', () => {
    expect(metaAtrasada({ ...meta, guardadoCentavos: 100000 }, '2027-03-01')).toBe(true);
  });
  it('aparece nos alertas', () => {
    expect(gerarAlertas(entrada({ metas: [meta] })).map((a) => a.id)).toEqual(['meta:m']);
  });
});

describe('ritmo diário', () => {
  it('projeção no ritmo atual', () => {
    expect(projecaoDeSaidas(150000, '2026-12-15')).toBe(310000);
  });
  it('alerta quando a projeção passa do que entrou', () => {
    const r = gerarAlertas(entrada({ resumo: { ...vazio, entrou: 200000, saiu: 150000 } }));
    expect(r.map((a) => a.id)).toEqual(['ritmo']);
  });
  it('não alerta nos primeiros dias, nem quando cabe', () => {
    expect(gerarAlertas(entrada({ hoje: '2026-12-03', resumo: { ...vazio, entrou: 100, saiu: 90000 } }))).toEqual([]);
    expect(gerarAlertas(entrada({ resumo: { ...vazio, entrou: 400000, saiu: 150000 } }))).toEqual([]);
  });
});

describe('regras gerais', () => {
  it('só o mês atual gera alerta', () => {
    expect(gerarAlertas(entrada({ mes: '2026-11', pendentes: [conta('2026-12-10')] }))).toEqual([]);
  });
  it('alerta dispensado neste mês some, em outro mês volta', () => {
    const pendentes = [conta('2026-12-10')];
    expect(gerarAlertas(entrada({ pendentes, dispensados: { 'conta-atrasada': '2026-12' } }))).toEqual([]);
    expect(gerarAlertas(entrada({ pendentes, dispensados: { 'conta-atrasada': '2026-11' } }))).toHaveLength(1);
  });
  it('é determinístico', () => {
    const e = entrada({ pendentes: [conta('2026-12-10')], resumo: { ...vazio, entrou: 200000, saiu: 150000 } });
    expect(gerarAlertas(e)).toEqual(gerarAlertas(e));
  });
});
