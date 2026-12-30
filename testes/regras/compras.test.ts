// Regras da lista de compras: campos novos (preço em centavos, observação,
// rede, importacaoId), favoritos e histórico de preço. Rode com
// `npm run test:regras` (precisa do emulador do Firestore e Java).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, deleteDoc, getDoc } from 'firebase/firestore';

let ambiente: RulesTestEnvironment;

beforeAll(async () => {
  ambiente = await initializeTestEnvironment({
    projectId: 'demo-zagoapp-compras',
    firestore: {
      rules: readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => {
  await ambiente?.cleanup();
});

const itemBase = {
  product: 'Arroz',
  quantity: 2,
  unit: 'kg',
  category: 'Compra da semana',
  aisle: 'Grãos',
  collected: false,
};

beforeEach(async () => {
  await ambiente.clearFirestore();
  await ambiente.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'shopping_lists', 'mercado', 'items', 'i1'), { ...itemBase });
  });
});

const semToken = () => ambiente.unauthenticatedContext().firestore();
const perfil = (id: string) =>
  ambiente.authenticatedContext(id, { familia: true, firebase: { sign_in_provider: 'custom' } }).firestore();
const item = (db: ReturnType<typeof semToken>, id = 'i1') => doc(db, 'shopping_lists', 'mercado', 'items', id);

describe('itens: campos novos', () => {
  it('cria item com preço em centavos, observação, rede e importacaoId', async () => {
    await assertSucceeds(
      setDoc(item(perfil('vander'), 'novo'), {
        ...itemBase,
        priceCents: 1290,
        observacao: 'tipo 1',
        targetMarket: 'Sonda',
        importacaoId: 'imp-1',
      })
    );
  });

  it('recusa preço decimal, negativo, texto ou absurdo', async () => {
    const db = perfil('vander');
    await assertFails(setDoc(item(db, 'a'), { ...itemBase, priceCents: 12.9 }));
    await assertFails(setDoc(item(db, 'b'), { ...itemBase, priceCents: -1 }));
    await assertFails(setDoc(item(db, 'c'), { ...itemBase, priceCents: '12,90' }));
    await assertFails(setDoc(item(db, 'd'), { ...itemBase, priceCents: 100000001 }));
  });

  it('recusa observação, rede e importacaoId com tipo ou tamanho errado', async () => {
    const db = perfil('vander');
    await assertFails(setDoc(item(db, 'a'), { ...itemBase, observacao: 'x'.repeat(301) }));
    await assertFails(setDoc(item(db, 'b'), { ...itemBase, observacao: 5 }));
    await assertFails(setDoc(item(db, 'c'), { ...itemBase, targetMarket: 'y'.repeat(101) }));
    await assertFails(setDoc(item(db, 'd'), { ...itemBase, importacaoId: 'z'.repeat(61) }));
  });

  it('atualiza preço e observação, e aceita null para limpar', async () => {
    const db = perfil('amanda');
    await assertSucceeds(updateDoc(item(db), { priceCents: 990, observacao: 'forte' }));
    await assertSucceeds(updateDoc(item(db), { priceCents: null, observacao: null }));
  });

  it('atualização recusa preço inválido e campo fora da lista', async () => {
    const db = perfil('amanda');
    await assertFails(updateDoc(item(db), { priceCents: 9.5 }));
    await assertFails(updateDoc(item(db), { priceCents: -5 }));
    await assertFails(updateDoc(item(db), { importacaoId: 'outra' }));
    await assertFails(updateDoc(item(db), { addedBy: 'amanda' }));
  });

  it('sem token nada passa', async () => {
    const db = semToken();
    await assertFails(setDoc(item(db, 'x'), { ...itemBase, priceCents: 100 }));
    await assertFails(getDoc(item(db)));
    await assertFails(deleteDoc(item(db)));
  });

  it('o membro apaga item (desfazer importação)', async () => {
    await assertSucceeds(deleteDoc(item(perfil('lucas'))));
  });
});

describe('shopping_favorites', () => {
  const fav = { product: 'Leite', unit: 'L', aisle: 'Frios', quantity: 6, favorito: true, vezes: 1 };
  const ref = (db: ReturnType<typeof semToken>, id = 'leite') => doc(db, 'shopping_favorites', id);

  it('membro cria, atualiza, lê e apaga', async () => {
    const db = perfil('renata');
    await assertSucceeds(setDoc(ref(db), fav));
    await assertSucceeds(updateDoc(ref(db), { favorito: false, vezes: 2 }));
    await assertSucceeds(getDoc(ref(db)));
    await assertSucceeds(deleteDoc(ref(db)));
  });

  it('recusa campos com tipo errado', async () => {
    const db = perfil('renata');
    await assertFails(setDoc(ref(db), { ...fav, favorito: 'sim' }));
    await assertFails(setDoc(ref(db), { ...fav, vezes: 1.5 }));
    await assertFails(setDoc(ref(db), { ...fav, product: '' }));
    await assertFails(setDoc(ref(db), { ...fav, quantity: 0 }));
  });

  it('sem token nada passa', async () => {
    await assertFails(setDoc(ref(semToken()), fav));
    await assertFails(getDoc(ref(semToken())));
  });
});

describe('price_history com priceCents', () => {
  const registro = {
    productKey: 'arroz',
    productName: 'Arroz',
    market: 'Sonda',
    price: 12.9,
    quantity: 1,
    registeredBy: 'vander',
  };

  it('aceita priceCents inteiro e recusa o resto', async () => {
    const db = perfil('vander');
    await assertSucceeds(setDoc(doc(db, 'price_history', 'a'), { ...registro, priceCents: 1290 }));
    await assertSucceeds(setDoc(doc(db, 'price_history', 'b'), registro));
    await assertFails(setDoc(doc(db, 'price_history', 'c'), { ...registro, priceCents: 12.9 }));
    await assertFails(setDoc(doc(db, 'price_history', 'd'), { ...registro, priceCents: -3 }));
  });

  it('continua sem edição (só apagar)', async () => {
    const db = perfil('vander');
    await assertSucceeds(setDoc(doc(db, 'price_history', 'a'), registro));
    await assertFails(updateDoc(doc(db, 'price_history', 'a'), { price: 1 }));
    await assertSucceeds(deleteDoc(doc(db, 'price_history', 'a')));
  });
});

describe('markets', () => {
  const mercado = { familyId: 'familia-zago', name: 'Sonda' };

  it('a família lê e cria; sem token não lê nem cria', async () => {
    const db = perfil('vander');
    await assertSucceeds(setDoc(doc(db, 'markets', 'm1'), mercado));
    await assertSucceeds(getDoc(doc(db, 'markets', 'm1')));
    await assertFails(setDoc(doc(semToken(), 'markets', 'm2'), mercado));
    await assertFails(getDoc(doc(semToken(), 'markets', 'm1')));
  });

  it('recusa sem nome, aceita sem localização', async () => {
    const db = perfil('vander');
    await assertFails(setDoc(doc(db, 'markets', 'm3'), { ...mercado, name: '' }));
    await assertSucceeds(setDoc(doc(db, 'markets', 'm4'), { ...mercado, location: 'Barueri' }));
  });

  it('não edita, só apaga', async () => {
    const db = perfil('vander');
    await assertSucceeds(setDoc(doc(db, 'markets', 'm5'), mercado));
    await assertFails(updateDoc(doc(db, 'markets', 'm5'), { name: 'Outro' }));
    await assertSucceeds(deleteDoc(doc(db, 'markets', 'm5')));
  });
});

describe('priceItems', () => {
  const item = {
    familyId: 'familia-zago',
    productName: 'Arroz',
    normalizedName: 'arroz',
    category: 'Grãos',
    prices: [],
    createdBy: 'vander',
  };

  it('a família lê e cria; sem token não lê nem cria', async () => {
    const db = perfil('vander');
    await assertSucceeds(setDoc(doc(db, 'priceItems', 'p1'), item));
    await assertSucceeds(getDoc(doc(db, 'priceItems', 'p1')));
    await assertFails(setDoc(doc(semToken(), 'priceItems', 'p2'), item));
    await assertFails(getDoc(doc(semToken(), 'priceItems', 'p1')));
  });

  it('atualiza só prices/category/updatedAt', async () => {
    const db = perfil('vander');
    await assertSucceeds(setDoc(doc(db, 'priceItems', 'p3'), item));
    await assertSucceeds(updateDoc(doc(db, 'priceItems', 'p3'), { prices: [{ marketId: 'm1', price: 10 }] }));
    await assertFails(updateDoc(doc(db, 'priceItems', 'p3'), { productName: 'Outro' }));
  });

  it('apaga', async () => {
    const db = perfil('vander');
    await assertSucceeds(setDoc(doc(db, 'priceItems', 'p4'), item));
    await assertSucceeds(deleteDoc(doc(db, 'priceItems', 'p4')));
  });
});
