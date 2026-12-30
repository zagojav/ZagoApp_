// A importação de CSV (hooks/useCompras.ts) contra o emulador do Firestore,
// com as regras de verdade ligadas. Prova que item com preço e rede também
// entra no histórico de preços (price_history), e que desfazer a importação
// apaga os dois.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { collection, getDocs, query, where } from 'firebase/firestore';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';

const ambiente = vi.hoisted(() => ({ env: null as RulesTestEnvironment | null }));

// constants/personProfiles.ts carrega imagens com require(), que o projeto
// "regras" (puro Node, sem o transform do react-native-web) não entende.
vi.mock('@/constants/personProfiles', () => ({ FAMILY_ID: 'familia-teste' }));

vi.mock('@/services/firebase', async () => {
  const { readFileSync } = await import('node:fs');
  const path = await import('node:path');
  const { initializeTestEnvironment } = await import('@firebase/rules-unit-testing');
  const env = await initializeTestEnvironment({
    projectId: 'demo-zagoapp-compras-importacao',
    firestore: { rules: readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8080 },
  });
  ambiente.env = env;
  return { db: env.authenticatedContext('vander', { familia: true, firebase: { sign_in_provider: 'custom' } }).firestore() };
});

import { desfazerImportacao, gravarImportacao } from '@/hooks/useCompras';
import type { PlanoImportacao } from '@/lib/compras/csv';

const LISTA = 'mercado';
const pessoa = { id: 'vander' as const, nome: 'Vander' };

async function precosDaImportacao(importacaoId: string) {
  const { db } = await import('@/services/firebase');
  return getDocs(query(collection(db, 'price_history'), where('importacaoId', '==', importacaoId)));
}

beforeAll(async () => {
  expect(ambiente.env).toBeDefined();
});
afterAll(async () => {
  await ambiente.env?.cleanup();
});
beforeEach(async () => {
  await ambiente.env!.clearFirestore();
});

describe('importação de CSV com preço', () => {
  it('item com preço e rede entra no histórico de preços (total = preço unitário x quantidade)', async () => {
    const plano: PlanoImportacao = {
      criar: [{ product: 'Arroz integral', quantity: 2, unit: 'kg', aisle: 'Grãos', priceCents: 1290, rede: 'Sonda', observacao: null }],
      somar: [],
      ignorados: 0,
      comErro: 0,
    };
    const r = await gravarImportacao(LISTA, plano, new Map(), pessoa, () => {});
    const precos = await precosDaImportacao(r.importacaoId);
    expect(precos.docs).toHaveLength(1);
    expect(precos.docs[0].data()).toMatchObject({ market: 'Sonda', priceCents: 2580, price: 25.8, quantity: 2, registeredBy: 'vander' });
  });

  it('item com preço mas sem rede não entra no histórico (não dá pra comparar "mais barata")', async () => {
    const plano: PlanoImportacao = {
      criar: [{ product: 'Leite', quantity: 6, unit: 'L', aisle: 'Frios', priceCents: 549, rede: null, observacao: null }],
      somar: [],
      ignorados: 0,
      comErro: 0,
    };
    const r = await gravarImportacao(LISTA, plano, new Map(), pessoa, () => {});
    expect((await precosDaImportacao(r.importacaoId)).docs).toHaveLength(0);
  });

  it('item sem preço não entra no histórico', async () => {
    const plano: PlanoImportacao = {
      criar: [{ product: 'Sabão em pó', quantity: 1, unit: 'caixa', aisle: 'Limpeza', priceCents: null, rede: 'Sonda', observacao: null }],
      somar: [],
      ignorados: 0,
      comErro: 0,
    };
    const r = await gravarImportacao(LISTA, plano, new Map(), pessoa, () => {});
    expect((await precosDaImportacao(r.importacaoId)).docs).toHaveLength(0);
  });

  it('desfazer a importação apaga o item e o preço anotado', async () => {
    const plano: PlanoImportacao = {
      criar: [{ product: 'Arroz integral', quantity: 2, unit: 'kg', aisle: 'Grãos', priceCents: 1290, rede: 'Sonda', observacao: null }],
      somar: [],
      ignorados: 0,
      comErro: 0,
    };
    const r = await gravarImportacao(LISTA, plano, new Map(), pessoa, () => {});
    expect((await precosDaImportacao(r.importacaoId)).docs).toHaveLength(1);

    await desfazerImportacao(LISTA, r);

    expect((await precosDaImportacao(r.importacaoId)).docs).toHaveLength(0);
  });
});
