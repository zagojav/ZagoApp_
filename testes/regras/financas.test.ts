// Regras das Finanças: além de "só o dono", o formato dos dados é conferido.
// Roda no emulador (npm run test:regras).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, increment, setDoc, writeBatch, getDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { montarLancamentos } from '@/lib/financas/lancamento';
import { efeitosDaTransacao } from '@/lib/financas/resumo';
import { GRAVACOES } from '@/lib/financas/diagnostico';

let ambiente: RulesTestEnvironment;

beforeAll(async () => {
  ambiente = await initializeTestEnvironment({
    projectId: 'demo-zagoapp-financas',
    firestore: { rules: readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(async () => {
  await ambiente?.cleanup();
});
beforeEach(async () => {
  await ambiente.clearFirestore();
});

const perfil = (id: string) => ambiente.authenticatedContext(id, { familia: true, firebase: { sign_in_provider: 'custom' } }).firestore();
type Banco = ReturnType<typeof perfil>;
const dados = (db: Banco, ...caminho: string[]) => doc(db, 'usuarios', 'vander', 'financas', 'dados', ...caminho);

// Mesmo formato que o app grava (services/financas/repositorio.ts).
function transacaoValida() {
  const [t] = montarLancamentos(
    { tipo: 'despesa', valorCentavos: 1290, data: '2026-12-29', descricao: 'Pão', categoriaId: 'mercado', contaId: 'carteira' },
    { hoje: '2026-12-29', conta: null, novoId: () => 'tx1', agora: Date.now() }
  );
  const { id: _id, ...resto } = t;
  void _id;
  return resto;
}

describe('transações', () => {
  it('aceita o formato real do app', async () => {
    await assertSucceeds(setDoc(dados(perfil('vander'), 'transacoes', 'tx1'), transacaoValida()));
  });
  it('rejeita valor zero, negativo, quebrado ou texto', async () => {
    const db = perfil('vander');
    for (const valorCentavos of [0, -5, 10.5, '1000', null]) {
      await assertFails(setDoc(dados(db, 'transacoes', 'x'), { ...transacaoValida(), valorCentavos }));
    }
  });
  it('rejeita valor absurdo', async () => {
    await assertFails(setDoc(dados(perfil('vander'), 'transacoes', 'x'), { ...transacaoValida(), valorCentavos: 1e12 }));
  });
  it('rejeita tipo desconhecido, descrição longa e categoria que não é texto', async () => {
    const db = perfil('vander');
    await assertFails(setDoc(dados(db, 'transacoes', 'x'), { ...transacaoValida(), tipo: 'roubo' }));
    await assertFails(setDoc(dados(db, 'transacoes', 'x'), { ...transacaoValida(), descricao: 'a'.repeat(201) }));
    await assertFails(setDoc(dados(db, 'transacoes', 'x'), { ...transacaoValida(), categoriaId: 42 }));
    await assertFails(setDoc(dados(db, 'transacoes', 'x'), { ...transacaoValida(), pago: 'sim' }));
  });
  it('dono lê, edita e apaga; outro perfil não', async () => {
    const dono = perfil('vander');
    await assertSucceeds(setDoc(dados(dono, 'transacoes', 'tx1'), transacaoValida()));
    await assertSucceeds(getDoc(dados(dono, 'transacoes', 'tx1')));
    await assertSucceeds(updateDoc(dados(dono, 'transacoes', 'tx1'), { valorCentavos: 2000 }));
    await assertFails(getDoc(dados(perfil('amanda'), 'transacoes', 'tx1')));
    await assertFails(deleteDoc(dados(perfil('amanda'), 'transacoes', 'tx1')));
    await assertSucceeds(deleteDoc(dados(dono, 'transacoes', 'tx1')));
  });
});

describe('lote atômico: lançamento + resumo + conta com increment', () => {
  it('passa nas regras do jeito que o app grava', async () => {
    const db = perfil('vander');
    const [t] = montarLancamentos(
      { tipo: 'despesa', valorCentavos: 5000, data: '2026-12-29', descricao: '', categoriaId: 'mercado', contaId: 'carteira' },
      { hoje: '2026-12-29', conta: null, novoId: () => 'tx2', agora: 1 }
    );
    const ef = efeitosDaTransacao(t);
    const delta = ef.resumos['2026-12'];
    const lote = writeBatch(db);
    const { id, ...corpo } = t;
    lote.set(dados(db, 'transacoes', id), corpo);
    lote.set(dados(db, 'resumos', '2026-12'), { saiu: increment(delta.saiu), porCategoria: { mercado: increment(5000) }, atualizadoEm: 1 }, { merge: true });
    lote.set(dados(db, 'contas', 'carteira'), { saldoCentavos: increment(-5000) }, { merge: true });
    lote.set(dados(db, 'categorias', 'mercado'), { usos: increment(1) }, { merge: true });
    await assertSucceeds(lote.commit());
    // Aplicar de novo soma (é o que o increment faz).
    const lote2 = writeBatch(db);
    lote2.set(dados(db, 'resumos', '2026-12'), { saiu: increment(100) }, { merge: true });
    await assertSucceeds(lote2.commit());
  });
});

describe('resumos, contas, categorias, orçamentos, metas, dívidas, recorrências, config', () => {
  it('resumo: números inteiros e id AAAA-MM', async () => {
    const db = perfil('vander');
    await assertSucceeds(setDoc(dados(db, 'resumos', '2026-12'), { entrou: 100, saiu: 50, aReceber: 0, aPagar: 0, porCategoria: { mercado: 50 } }));
    await assertFails(setDoc(dados(db, 'resumos', '2026-12'), { entrou: 'muito' }));
    await assertFails(setDoc(dados(db, 'resumos', '2026-12'), { entrou: 1.5 }));
    await assertFails(setDoc(dados(db, 'resumos', 'dezembro'), { entrou: 1 }));
  });
  it('conta e categoria', async () => {
    const db = perfil('vander');
    await assertSucceeds(setDoc(dados(db, 'contas', 'c'), { nome: 'Nubank', saldoCentavos: 0, arquivada: false }));
    await assertFails(setDoc(dados(db, 'contas', 'c'), { nome: 'x'.repeat(61), saldoCentavos: 0 }));
    await assertFails(setDoc(dados(db, 'contas', 'c'), { nome: 'ok', saldoCentavos: 1.5 }));
    await assertSucceeds(setDoc(dados(db, 'categorias', 'k'), { nome: 'Mercado', icone: '🛒', usos: 3, arquivada: false }));
    await assertFails(setDoc(dados(db, 'categorias', 'k'), { nome: 'Mercado', icone: '🛒', usos: 'três' }));
  });
  it('orçamento, meta, dívida e recorrência', async () => {
    const db = perfil('vander');
    await assertSucceeds(setDoc(dados(db, 'orcamentos', 'mercado'), { categoriaId: 'mercado', limiteCentavos: 80000 }));
    await assertFails(setDoc(dados(db, 'orcamentos', 'mercado'), { categoriaId: 'mercado', limiteCentavos: -1 }));
    await assertSucceeds(setDoc(dados(db, 'metas', 'm'), { nome: 'Viagem', alvoCentavos: 500000, guardadoCentavos: 0, aportes: [] }));
    await assertFails(setDoc(dados(db, 'metas', 'm'), { nome: 'Viagem', alvoCentavos: 500000, aportes: 'x' }));
    await assertSucceeds(setDoc(dados(db, 'dividas', 'd'), { nome: 'Cartão', saldoCentavos: 100000, minimoCentavos: 10000, taxaMensalPct: 12 }));
    await assertFails(setDoc(dados(db, 'dividas', 'd'), { nome: 'Cartão', saldoCentavos: -1 }));
    await assertSucceeds(setDoc(dados(db, 'recorrencias', 'r'), { descricao: 'Aluguel', valorCentavos: 120000, ativa: true }));
    await assertFails(setDoc(dados(db, 'recorrencias', 'r'), { descricao: 'Aluguel', valorCentavos: 120000, ativa: 'sim' }));
  });
  it('config', async () => {
    const db = perfil('vander');
    const cfg = doc(db, 'usuarios', 'vander', 'financas', 'config');
    await assertSucceeds(setDoc(cfg, { ocultarSempre: true, onboardingFeito: false, rendaMensalCentavos: 500000, alertasDispensados: { 'ritmo': '2026-12' } }));
    await assertSucceeds(setDoc(cfg, { ocultarSempre: false, rendaMensalCentavos: null }, { merge: true }));
    await assertFails(setDoc(cfg, { ocultarSempre: 'sim' }));
    await assertFails(setDoc(cfg, { rendaMensalCentavos: 12.5 }));
    await assertFails(setDoc(doc(perfil('amanda'), 'usuarios', 'vander', 'financas', 'config'), { ocultarSempre: true }));
  });
  it('caminhos que o app não usa continuam negados, mesmo para o dono', async () => {
    const db = perfil('vander');
    await assertFails(setDoc(dados(db, 'qualquer', 'x'), { a: 1 }));
    await assertFails(setDoc(doc(db, 'usuarios', 'vander', 'financas', 'outro'), { a: 1 }));
    await assertFails(setDoc(doc(db, 'usuarios', 'vander', 'financas', 'dados', 'transacoes', 'tx', 'sub', 'y'), { a: 1 }));
  });
});

describe('tela Diagnóstico: os dados de teste de cada gravação passam nas regras', () => {
  it('cria e apaga o registro de teste de cada coleção, do jeito que o Diagnóstico faz', async () => {
    const db = perfil('vander');
    for (const item of GRAVACOES) {
      const ref = dados(db, item.id, item.docId);
      await assertSucceeds(setDoc(ref, item.dados));
      await assertSucceeds(deleteDoc(ref));
    }
  });
});
