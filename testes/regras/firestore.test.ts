// Testes das regras do Firestore no emulador (npm run test:regras).
// Provam: sem token nada acessa; um perfil não acessa as finanças nem os
// lembretes do outro; segredos do servidor ficam fechados; o anônimo
// antigo continua funcionando durante a transição.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs } from 'firebase/firestore';

let ambiente: RulesTestEnvironment;

beforeAll(async () => {
  ambiente = await initializeTestEnvironment({
    projectId: 'demo-zagoapp',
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

// Dados de base gravados sem regras (como o seed faria).
beforeEach(async () => {
  await ambiente.clearFirestore();
  await ambiente.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const id of ['vander', 'amanda']) {
      // Igual ao documento real do Vander: SEM o campo photoUrl.
      await setDoc(doc(db, 'users', id), { name: id, role: 'member', familyId: 'f', pinHash: null, pinSet: false });
    }
    await setDoc(doc(db, 'families', 'f'), { name: 'Família' });
    await setDoc(doc(db, 'shopping_lists', 'mercado'), { nome: 'Mercado' });
    await setDoc(doc(db, 'reminders', 'r-vander'), { userId: 'vander', subject: 'Remédio', date: '2026-12-30', completed: false });
    await setDoc(doc(db, 'usuarios', 'vander', 'financas', 'dados', 'transacoes', 't1'), { valorCentavos: 1000 });
    await setDoc(doc(db, 'segredos_pin', 'vander'), { hash: 'x', sal: 'y' });
    await setDoc(doc(db, 'tentativas_pin', 'perfil_vander'), { erros: 1 });
  });
});

const semToken = () => ambiente.unauthenticatedContext().firestore();
const anonimo = () =>
  ambiente.authenticatedContext('anon-123', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const perfil = (id: string) =>
  ambiente.authenticatedContext(id, { familia: true, firebase: { sign_in_provider: 'custom' } }).firestore();
const perfilDeTeste = () =>
  ambiente.authenticatedContext('teste-abcdefghijkl', { teste: true, firebase: { sign_in_provider: 'custom' } }).firestore();

const transacaoDoVander = (db: ReturnType<typeof semToken>) =>
  doc(db, 'usuarios', 'vander', 'financas', 'dados', 'transacoes', 't1');

describe('sem token', () => {
  it('não lê nada', async () => {
    const db = semToken();
    await assertFails(getDoc(doc(db, 'users', 'vander')));
    await assertFails(getDoc(doc(db, 'families', 'f')));
    await assertFails(getDoc(doc(db, 'shopping_lists', 'mercado')));
    await assertFails(getDoc(doc(db, 'reminders', 'r-vander')));
    await assertFails(getDoc(transacaoDoVander(db)));
  });
  it('não escreve nada', async () => {
    const db = semToken();
    await assertFails(setDoc(doc(db, 'shopping_lists', 'nova'), { nome: 'x' }));
    await assertFails(setDoc(transacaoDoVander(db), { valorCentavos: 1 }));
  });
});

describe('finanças são só do dono', () => {
  it('o dono lê e escreve as próprias', async () => {
    const db = perfil('vander');
    await assertSucceeds(getDoc(transacaoDoVander(db)));
    await assertSucceeds(setDoc(doc(db, 'usuarios', 'vander', 'financas', 'dados', 'transacoes', 't2'), { valorCentavos: 500 }));
    await assertSucceeds(deleteDoc(doc(db, 'usuarios', 'vander', 'financas', 'dados', 'transacoes', 't2')));
  });
  it('outro perfil da família não lê nem escreve', async () => {
    const db = perfil('amanda');
    await assertFails(getDoc(transacaoDoVander(db)));
    await assertFails(setDoc(transacaoDoVander(db), { valorCentavos: 1 }));
    await assertFails(getDocs(collection(db, 'usuarios', 'vander', 'financas', 'dados', 'transacoes')));
  });
  it('anônimo antigo não acessa finanças', async () => {
    const db = anonimo();
    await assertFails(getDoc(transacaoDoVander(db)));
    await assertFails(setDoc(transacaoDoVander(db), { valorCentavos: 1 }));
  });
  it('perfil de teste não acessa finanças', async () => {
    await assertFails(getDoc(transacaoDoVander(perfilDeTeste())));
  });
});

describe('segredos do servidor', () => {
  it('ninguém pelo app lê ou escreve segredos_pin e tentativas_pin', async () => {
    for (const db of [perfil('vander'), anonimo(), semToken()]) {
      await assertFails(getDoc(doc(db, 'segredos_pin', 'vander')));
      await assertFails(setDoc(doc(db, 'segredos_pin', 'vander'), { hash: 'z' }));
      await assertFails(getDoc(doc(db, 'tentativas_pin', 'perfil_vander')));
      await assertFails(deleteDoc(doc(db, 'tentativas_pin', 'perfil_vander')));
    }
  });
});

describe('áreas da família', () => {
  it('perfil com token usa Listas e Família', async () => {
    const db = perfil('vander');
    await assertSucceeds(getDoc(doc(db, 'families', 'f')));
    await assertSucceeds(getDoc(doc(db, 'shopping_lists', 'mercado')));
  });
  it('anônimo antigo continua funcionando na transição', async () => {
    const db = anonimo();
    await assertSucceeds(getDoc(doc(db, 'families', 'f')));
    await assertSucceeds(getDoc(doc(db, 'shopping_lists', 'mercado')));
  });
  it('token sem a claim familia (perfil de teste) não entra', async () => {
    const db = perfilDeTeste();
    await assertFails(getDoc(doc(db, 'families', 'f')));
    await assertFails(getDoc(doc(db, 'shopping_lists', 'mercado')));
    await assertFails(getDoc(doc(db, 'users', 'vander')));
  });
});

describe('lembretes são só do dono', () => {
  it('o dono lê o próprio e consulta os seus', async () => {
    const db = perfil('vander');
    await assertSucceeds(getDoc(doc(db, 'reminders', 'r-vander')));
    await assertSucceeds(getDocs(query(collection(db, 'reminders'), where('userId', '==', 'vander'))));
  });
  it('outro perfil não lê nem apaga', async () => {
    const db = perfil('amanda');
    await assertFails(getDoc(doc(db, 'reminders', 'r-vander')));
    await assertFails(getDocs(query(collection(db, 'reminders'), where('userId', '==', 'vander'))));
    await assertFails(deleteDoc(doc(db, 'reminders', 'r-vander')));
  });
  it('não dá para criar lembrete em nome de outro', async () => {
    const db = perfil('amanda');
    await assertFails(
      setDoc(doc(db, 'reminders', 'falso'), { userId: 'vander', subject: 'x', date: '2026-12-30', completed: false })
    );
    await assertSucceeds(
      setDoc(doc(db, 'reminders', 'meu'), { userId: 'amanda', subject: 'x', date: '2026-12-30', completed: false })
    );
  });
});

describe('documento users', () => {
  it('regressão do bug do Vander: anônimo grava PIN em doc sem photoUrl', async () => {
    await assertSucceeds(
      updateDoc(doc(anonimo(), 'users', 'vander'), { pinHash: 'a'.repeat(64), pinSet: true, updatedAt: 1 })
    );
  });
  it('perfil com token troca só a própria foto', async () => {
    await assertSucceeds(updateDoc(doc(perfil('vander'), 'users', 'vander'), { photoUrl: 'https://x/y.jpg', updatedAt: 1 }));
    await assertFails(updateDoc(doc(perfil('amanda'), 'users', 'vander'), { photoUrl: 'https://x/z.jpg' }));
  });
  it('perfil com token não mexe no PIN direto (só pelo servidor)', async () => {
    await assertFails(updateDoc(doc(perfil('vander'), 'users', 'vander'), { pinHash: 'b'.repeat(64) }));
    await assertFails(updateDoc(doc(perfil('vander'), 'users', 'vander'), { pinSet: true }));
  });
  it('ninguém vira admin nem apaga perfil', async () => {
    await assertFails(updateDoc(doc(perfil('vander'), 'users', 'vander'), { role: 'admin' }));
    await assertFails(deleteDoc(doc(perfil('vander'), 'users', 'amanda')));
  });
});

describe('minhas tarefas e calendário são só do dono', () => {
  beforeEach(async () => {
    await ambiente.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'personal_tasks', 'pt-vander'), { userId: 'vander', title: 'Pagar luz', completed: false });
      await setDoc(doc(db, 'calendar_events', 'ce-vander'), {
        userId: 'vander', title: 'Médico', date: '2026-12-30', description: '', time: '10:00',
      });
    });
  });
  it('o dono lê, consulta e edita', async () => {
    const db = perfil('vander');
    await assertSucceeds(getDoc(doc(db, 'personal_tasks', 'pt-vander')));
    await assertSucceeds(getDocs(query(collection(db, 'calendar_events'), where('userId', '==', 'vander'))));
    await assertSucceeds(updateDoc(doc(db, 'personal_tasks', 'pt-vander'), { completed: true }));
  });
  it('outro perfil não lê, não edita e não cria em nome dele', async () => {
    const db = perfil('amanda');
    await assertFails(getDoc(doc(db, 'personal_tasks', 'pt-vander')));
    await assertFails(getDoc(doc(db, 'calendar_events', 'ce-vander')));
    await assertFails(updateDoc(doc(db, 'personal_tasks', 'pt-vander'), { completed: true }));
    await assertFails(deleteDoc(doc(db, 'calendar_events', 'ce-vander')));
    await assertFails(setDoc(doc(db, 'personal_tasks', 'falso'), { userId: 'vander', title: 'x', completed: false }));
  });
  it('anônimo antigo continua funcionando na transição', async () => {
    await assertSucceeds(getDoc(doc(anonimo(), 'personal_tasks', 'pt-vander')));
  });
});
