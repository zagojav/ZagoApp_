// Teste de integração da camada de dados (services/financas/repositorio.ts)
// contra o emulador do Firestore, COM as regras de verdade ligadas e logado
// como um perfil. Prova que lançamento + resumo + conta + categoria mudam
// juntos, que excluir devolve tudo a zero e que gerar recorrência duas vezes
// não duplica.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';


import { doc, getDoc, getDocs } from 'firebase/firestore';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';

const ambiente = vi.hoisted(() => ({ env: null as RulesTestEnvironment | null }));

vi.mock('@/services/firebase', async () => {
  const { readFileSync } = await import('node:fs');
  const path = await import('node:path');
  const { initializeTestEnvironment } = await import('@firebase/rules-unit-testing');
  const env = await initializeTestEnvironment({
    projectId: 'demo-zagoapp-repo',
    firestore: { rules: readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8080 },
  });
  ambiente.env = env;
  return { db: env.authenticatedContext('vander', { familia: true, firebase: { sign_in_provider: 'custom' } }).firestore() };
});

import * as repo from '@/services/financas/repositorio';
import { montarLancamentos, lancamentoDaRecorrencia, lancamentoDoAporte, escolherDoGrupo } from '@/lib/financas/lancamento';
import { normalizarResumo } from '@/lib/financas/normalizar';
import { categoriasIniciais } from '@/lib/financas/categoriasPadrao';
import type { Conta, Recorrencia, Transacao } from '@/lib/financas/tipos';

const P = 'vander' as const;
const hoje = '2026-12-29';
let n = 0;
const novoId = () => `t${++n}`;

const conhecidos = { contas: new Set(['carteira']), categorias: new Set(['mercado', 'lazer', 'salario']) };

async function lerResumo(mes: string) {
  const s = await getDoc(repo.docDe(P, 'resumos', mes));
  return s.exists() ? normalizarResumo(s.data()) : normalizarResumo({});
}
async function lerNumero(nome: 'contas' | 'categorias', id: string, campo: string): Promise<number> {
  const s = await getDoc(repo.docDe(P, nome, id));
  return s.exists() ? ((s.data()[campo] as number) ?? 0) : 0;
}

beforeAll(async () => {
  // O mock é resolvido no primeiro import de repo; garante que o ambiente existe.
  expect(ambiente.env).toBeDefined();
});
afterAll(async () => {
  await ambiente.env?.cleanup();
});
beforeEach(async () => {
  await ambiente.env!.clearFirestore();
  await ambiente.env!.withSecurityRulesDisabled(async (ctx) => {
    const { setDoc } = await import('firebase/firestore');
    await setDoc(doc(ctx.firestore(), 'usuarios', P, 'financas', 'dados', 'contas', 'carteira'), { nome: 'Carteira', saldoCentavos: 0, arquivada: false });
    for (const c of categoriasIniciais()) {
      const { id, ...d } = c;
      await setDoc(doc(ctx.firestore(), 'usuarios', P, 'financas', 'dados', 'categorias', id), d);
    }
  });
});

const montar = (valor: number, data: string, extra: Partial<Parameters<typeof montarLancamentos>[0]> = {}) =>
  montarLancamentos(
    { tipo: 'despesa', valorCentavos: valor, data, descricao: 'x', categoriaId: 'mercado', contaId: 'carteira', ...extra },
    { hoje, conta: null, novoId, agora: 1 }
  );

describe('lote atômico', () => {
  it('criar muda lançamento, resumo, conta e categoria juntos', async () => {
    const [t] = montar(12345, '2026-12-10');
    await repo.criarLancamentos(P, [t], conhecidos);
    expect(await lerResumo('2026-12')).toEqual({ entrou: 0, saiu: 12345, aReceber: 0, aPagar: 0, porCategoria: { mercado: 12345 } });
    expect(await lerNumero('contas', 'carteira', 'saldoCentavos')).toBe(-12345);
    expect(await lerNumero('categorias', 'mercado', 'usos')).toBe(1);
    expect((await getDoc(repo.docDe(P, 'transacoes', t.id))).exists()).toBe(true);
  });

  it('excluir devolve tudo a zero', async () => {
    const [t] = montar(5000, '2026-12-10');
    await repo.criarLancamentos(P, [t], conhecidos);
    const r = await repo.trocarLancamentos(P, [t.id], (atuais) => ({ remover: atuais, inserir: [] }), conhecidos);
    expect(r.antes).toHaveLength(1);
    expect(await lerResumo('2026-12')).toEqual({ entrou: 0, saiu: 0, aReceber: 0, aPagar: 0, porCategoria: {} });
    expect(await lerNumero('contas', 'carteira', 'saldoCentavos')).toBe(0);
    expect(await lerNumero('categorias', 'mercado', 'usos')).toBe(0);
    expect((await getDoc(repo.docDe(P, 'transacoes', t.id))).exists()).toBe(false);
  });

  it('editar valor, categoria e mês mantém a soma exata', async () => {
    const [t] = montar(10000, '2026-12-20');
    await repo.criarLancamentos(P, [t], conhecidos);
    await repo.trocarLancamentos(P, [t.id], ([atual]) => ({ remover: [atual], inserir: [{ ...atual, valorCentavos: 7777, categoriaId: 'lazer', data: '2027-01-02' }] }), conhecidos);
    expect((await lerResumo('2026-12')).saiu).toBe(0);
    expect(await lerResumo('2027-01')).toEqual({ entrou: 0, saiu: 7777, aReceber: 0, aPagar: 0, porCategoria: { lazer: 7777 } });
    expect(await lerNumero('contas', 'carteira', 'saldoCentavos')).toBe(-7777);
  });

  it('marcar como pago move de "a pagar" para "saiu"', async () => {
    const [t] = montar(9000, '2027-01-15');
    expect(t.pago).toBe(false);
    await repo.criarLancamentos(P, [t], conhecidos);
    expect((await lerResumo('2027-01')).aPagar).toBe(9000);
    expect(await lerNumero('contas', 'carteira', 'saldoCentavos')).toBe(0);
    await repo.trocarLancamentos(P, [t.id], ([a]) => ({ remover: [a], inserir: [{ ...a, pago: true, pagoEm: hoje }] }), conhecidos);
    expect(await lerResumo('2027-01')).toMatchObject({ aPagar: 0, saiu: 9000 });
    expect(await lerNumero('contas', 'carteira', 'saldoCentavos')).toBe(-9000);
  });

  it('parcelas: soma ao centavo, excluir só as próximas corrige os meses', async () => {
    const parcelas = montar(10000, '2026-12-05', { parcelas: 3 });
    await repo.criarLancamentos(P, parcelas, conhecidos);
    expect(parcelas.map((p) => p.valorCentavos)).toEqual([3333, 3333, 3334]);
    expect(await lerNumero('contas', 'carteira', 'saldoCentavos')).toBe(-3333); // só a 1ª está paga; as outras são contas a pagar
    const ids = await repo.idsDoGrupo(P, parcelas[0].parcelaGrupoId!);
    expect(ids.sort()).toEqual(parcelas.map((p) => p.id).sort());
    await repo.trocarLancamentos(P, parcelas.slice(1).map((p) => p.id), (atuais) => ({ remover: atuais, inserir: [] }), conhecidos);
    expect((await lerResumo('2026-12')).saiu).toBe(3333);
    expect(await lerResumo('2027-01')).toEqual({ entrou: 0, saiu: 0, aReceber: 0, aPagar: 0, porCategoria: {} });
    expect((await lerResumo('2027-02')).aPagar).toBe(0);
    expect(await lerNumero('contas', 'carteira', 'saldoCentavos')).toBe(-3333);
  });

  it('editar "esta e as próximas" não mexe nas parcelas anteriores nem no resumo delas', async () => {
    const parcelas = montar(9000, '2026-10-05', { parcelas: 3 }); // 3000 cada, out/nov/dez, todas já pagas (passado/hoje)
    await repo.criarLancamentos(P, parcelas, conhecidos);
    const ids = await repo.idsDoGrupo(P, parcelas[0].parcelaGrupoId!);
    // Mesma regra do contexto: ler o grupo todo, trocar só as parcelas >= 2.
    await repo.trocarLancamentos(
      P,
      ids,
      (atuais) => {
        const sel = escolherDoGrupo(atuais, parcelas[1], 'proximas');
        return { remover: sel, inserir: sel.map((t) => ({ ...t, valorCentavos: 4000, categoriaId: 'lazer' })) };
      },
      conhecidos
    );
    expect(await lerResumo('2026-10')).toEqual({ entrou: 0, saiu: 3000, aReceber: 0, aPagar: 0, porCategoria: { mercado: 3000 } });
    expect(await lerResumo('2026-11')).toEqual({ entrou: 0, saiu: 4000, aReceber: 0, aPagar: 0, porCategoria: { lazer: 4000 } });
    expect(await lerResumo('2026-12')).toEqual({ entrou: 0, saiu: 4000, aReceber: 0, aPagar: 0, porCategoria: { lazer: 4000 } });
    expect(await lerNumero('contas', 'carteira', 'saldoCentavos')).toBe(-(3000 + 4000 + 4000));
    expect((await getDoc(repo.docDe(P, 'transacoes', parcelas[0].id))).exists()).toBe(true);
  });

  it('duas gravações ao mesmo tempo somam (increment), sem perder nenhuma', async () => {
    const lote = Array.from({ length: 10 }, (_, i) => montar(100 + i, '2026-12-11')[0]);
    await Promise.all(lote.map((t) => repo.criarLancamentos(P, [t], conhecidos)));
    const esperado = lote.reduce((s, t) => s + t.valorCentavos, 0);
    expect((await lerResumo('2026-12')).saiu).toBe(esperado);
    expect(await lerNumero('contas', 'carteira', 'saldoCentavos')).toBe(-esperado);
  });
});

describe('recorrências', () => {
  const rec: Recorrencia = { id: 'r1', tipo: 'despesa', valorCentavos: 120000, descricao: 'Aluguel', categoriaId: 'mercado', contaId: 'carteira', dia: 5, ativa: true, ultimoMes: null, inicioMes: '2026-11' };
  it('gera os meses que faltam uma única vez, mesmo rodando duas vezes', async () => {
    const { setDoc } = await import('firebase/firestore');
    await setDoc(repo.docDe(P, 'recorrencias', 'r1'), (({ id, ...d }) => (void id, d))(rec));
    expect(await repo.gerarRecorrencias(P, [rec], [] as Conta[], hoje, conhecidos)).toBe(2); // nov e dez
    const depois = { ...rec, ultimoMes: '2026-12' as const };
    expect(await repo.gerarRecorrencias(P, [rec], [], hoje, conhecidos)).toBe(0); // ids fixos: já existem
    expect(await repo.gerarRecorrencias(P, [depois], [], hoje, conhecidos)).toBe(0);
    expect((await lerResumo('2026-11')).saiu).toBe(120000);
    expect((await lerResumo('2026-12')).saiu).toBe(120000);
    expect(lancamentoDaRecorrencia(rec, '2026-12', hoje, undefined, 1).id).toBe('rec_r1_2026-12');
    const rs = await getDoc(repo.docDe(P, 'recorrencias', 'r1'));
    expect(rs.data()?.ultimoMes).toBe('2026-12');
  });
});

describe('extrato paginado por cursor', () => {
  it('30 por página, sem repetir nem pular, até o fim', async () => {
    const todas: Transacao[] = [];
    for (let i = 0; i < 65; i++) todas.push(montar(100 + i, `2026-12-${String((i % 28) + 1).padStart(2, '0')}`)[0]);
    for (let i = 0; i < todas.length; i += 20) await repo.criarLancamentos(P, todas.slice(i, i + 20), conhecidos);
    const outroMes = montar(999, '2026-11-30')[0];
    await repo.criarLancamentos(P, [outroMes], conhecidos);

    const p1 = await repo.buscarPagina(P, '2026-12', null, null);
    expect(p1.itens).toHaveLength(30);
    expect(p1.fim).toBe(false);
    const p2 = await repo.buscarPagina(P, '2026-12', null, p1.cursor);
    expect(p2.itens).toHaveLength(30);
    const p3 = await repo.buscarPagina(P, '2026-12', null, p2.cursor);
    expect(p3.itens).toHaveLength(5);
    expect(p3.fim).toBe(true);

    const ids = [...p1.itens, ...p2.itens, ...p3.itens].map((t) => t.id);
    expect(new Set(ids).size).toBe(65);
    expect(ids).not.toContain(outroMes.id);
    const datas = [...p1.itens, ...p2.itens, ...p3.itens].map((t) => t.data);
    expect([...datas].sort().reverse()).toEqual(datas); // do mais novo ao mais antigo
  });

  it('filtro do servidor por categoria', async () => {
    await repo.criarLancamentos(P, [montar(100, '2026-12-01')[0], montar(200, '2026-12-02', { categoriaId: 'lazer' })[0]], conhecidos);
    const p = await repo.buscarPagina(P, '2026-12', { campo: 'categoriaId', valor: 'lazer' }, null);
    expect(p.itens.map((t) => t.valorCentavos)).toEqual([200]);
  });
});

describe('aporte de meta', () => {
  it('com conta, cria o lançamento junto: resumo e saldo mudam, e a meta guarda o valor', async () => {
    await repo.gravarDocumento(P, 'metas', 'm', { nome: 'Viagem', tipo: 'viagem', alvoCentavos: 100000, prazo: null, criadaEm: hoje, baseSemanalCentavos: null, guardadoCentavos: 0, aportes: [] });
    const { transacao, aporte } = lancamentoDoAporte({ metaNome: 'Viagem', valorCentavos: 5000, contaId: 'carteira', data: hoje }, { novoId, agora: 1 });

    await repo.aportarComLancamento(P, 'm', aporte, transacao, conhecidos);

    const meta = await getDoc(repo.docDe(P, 'metas', 'm'));
    expect(meta.data()?.guardadoCentavos).toBe(5000);
    expect(meta.data()?.aportes).toEqual([aporte]);
    expect(await lerResumo(hoje.slice(0, 7))).toMatchObject({ saiu: 5000 });
    expect(await lerNumero('contas', 'carteira', 'saldoCentavos')).toBe(-5000);
    expect((await getDoc(repo.docDe(P, 'transacoes', transacao.id))).exists()).toBe(true);
  });

  it('removendo o aporte, desfaz o lançamento: resumo, saldo e o guardado voltam a zero', async () => {
    await repo.gravarDocumento(P, 'metas', 'm', { nome: 'Viagem', tipo: 'viagem', alvoCentavos: 100000, prazo: null, criadaEm: hoje, baseSemanalCentavos: null, guardadoCentavos: 0, aportes: [] });
    const { transacao, aporte } = lancamentoDoAporte({ metaNome: 'Viagem', valorCentavos: 5000, contaId: 'carteira', data: hoje }, { novoId, agora: 1 });
    await repo.aportarComLancamento(P, 'm', aporte, transacao, conhecidos);

    await repo.removerAporte(P, 'm', aporte.id, conhecidos);

    const meta = await getDoc(repo.docDe(P, 'metas', 'm'));
    expect(meta.data()?.guardadoCentavos).toBe(0);
    expect(meta.data()?.aportes).toEqual([]);
    expect(await lerResumo(hoje.slice(0, 7))).toMatchObject({ saiu: 0 });
    expect(await lerNumero('contas', 'carteira', 'saldoCentavos')).toBe(0);
    expect((await getDoc(repo.docDe(P, 'transacoes', transacao.id))).exists()).toBe(false);
  });

  it('sem conta (metas antigas sem lançamento), só muda o guardado da meta', async () => {
    await repo.gravarDocumento(P, 'metas', 'm', { nome: 'Livre', tipo: 'livre', alvoCentavos: 100000, prazo: null, criadaEm: hoje, baseSemanalCentavos: null, guardadoCentavos: 0, aportes: [] });
    const { aporte } = lancamentoDoAporte({ metaNome: 'Livre', valorCentavos: 1000, contaId: null, data: hoje }, { novoId, agora: 1 });

    await repo.aportarComLancamento(P, 'm', aporte, null, conhecidos);

    expect(await lerResumo(hoje.slice(0, 7))).toMatchObject({ saiu: 0 });
    await repo.removerAporte(P, 'm', aporte.id, conhecidos);
    const meta = await getDoc(repo.docDe(P, 'metas', 'm'));
    expect(meta.data()?.guardadoCentavos).toBe(0);
  });
});

describe('apagar tudo', () => {
  it('remove todas as coleções e a configuração, só do perfil', async () => {
    await repo.criarLancamentos(P, [montar(100, '2026-12-01')[0]], conhecidos);
    await repo.gravarConfig(P, { ocultarSempre: true });
    await repo.apagarTudo(P);
    for (const nome of repo.NOMES_COLECAO) expect((await getDocs(repo.colecaoDe(P, nome))).size).toBe(0);
    expect((await getDoc(repo.docConfig(P))).exists()).toBe(false);
  });
});
