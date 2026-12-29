import { describe, expect, it } from 'vitest';
import { linhaCSV, montarJSON, neutralizarCelula, transacoesParaCSV } from './exportar';
import { traduzirErro, montarLogFin } from './erros';
import { categoriasIniciais } from './categoriasPadrao';
import type { Transacao } from './tipos';

describe('neutralizar células (injeção de fórmula)', () => {
  it.each(['=1+1', '+55', '-10', '@SOMA(A1)', '\tcmd', '\rcmd'])('"%s" ganha apóstrofo', (v) => {
    expect(neutralizarCelula(v).startsWith("'")).toBe(true);
  });
  it.each(['Mercado', '12,90', 'a=b', ''])('"%s" fica como está', (v) => {
    expect(neutralizarCelula(v)).toBe(v);
  });
  it('linha escapa aspas, ponto e vírgula e quebra de linha', () => {
    expect(linhaCSV(['a;b', 'diz "oi"', 'x\ny', '=HYPERLINK("x")'])).toBe('"a;b";"diz ""oi""";"x\ny";"\'=HYPERLINK(""x"")"');
  });
});

describe('CSV de lançamentos', () => {
  const t: Transacao = {
    id: '1', tipo: 'despesa', valorCentavos: 123456, data: '2026-12-10', descricao: '=cmd|calc', categoriaId: 'mercado', contaId: 'c1',
    contaDestinoId: null, pago: true, pagoEm: null, parcelaGrupoId: 'g', parcelaNumero: 2, parcelaTotal: 3, recorrenciaId: null, mesFatura: null, criadoEm: 0,
  };
  const csv = transacoesParaCSV([t], categoriasIniciais(), [
    { id: 'c1', nome: 'Nubank', tipo: 'corrente', saldoInicialCentavos: 0, saldoCentavos: 0, diaFechamento: null, diaVencimento: null, limiteCentavos: null, arquivada: false, criadoEm: 0 },
  ]);
  it('tem BOM, separador ; e cabeçalho em português', () => {
    expect(csv.startsWith('﻿Data;Tipo;Descrição;Categoria;Conta;Valor;Situação')).toBe(true);
  });
  it('valor positivo, parcela na descrição e fórmula neutralizada', () => {
    const linha = csv.split('\r\n')[1];
    expect(linha).toBe("10/12/2026;Despesa;'=cmd|calc (2/3);Mercado;Nubank;1.234,56;Pago");
    for (const campo of linha.split(';')) expect(/^[=+\-@]/.test(campo)).toBe(false);
  });
});

describe('JSON', () => {
  it('leva versão e data', () => {
    const j = JSON.parse(montarJSON({ contas: [], categorias: [], transacoes: [] }, new Date('2026-12-29T10:00:00Z')));
    expect(j).toMatchObject({ versao: 1, exportadoEm: '2026-12-29T10:00:00.000Z', transacoes: [] });
  });
});

describe('erros amigáveis', () => {
  it('traduz por tipo, com código pequeno', () => {
    expect(traduzirErro({ code: 'unavailable' })).toMatchObject({ tipo: 'sem-conexao', codigo: 'F01', podeTentarDeNovo: true });
    expect(traduzirErro({ code: 'permission-denied' })).toMatchObject({ tipo: 'permissao', codigo: 'F02', podeTentarDeNovo: false });
    expect(traduzirErro({ code: 'timeout' })).toMatchObject({ tipo: 'tempo', codigo: 'F04' });
    expect(traduzirErro({ code: 'firestore/aborted' })).toMatchObject({ tipo: 'conflito' });
    expect(traduzirErro(new Error('qualquer coisa'))).toMatchObject({ tipo: 'desconhecido', codigo: 'F99' });
    expect(traduzirErro(null).codigo).toBe('F99');
  });
  it('o log não carrega dado pessoal', () => {
    const e = Object.assign(new Error('Pagamento de R$ 5.000 para Maria'), { code: 'permission-denied' });
    const log = montarLogFin('salvar-lancamento', e);
    expect(log.startsWith('[FIN] ')).toBe(true);
    expect(log).not.toContain('Maria');
    expect(log).not.toContain('5.000');
    expect(log).toContain('F02');
  });
});
