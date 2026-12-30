// Semeia o emulador do Firestore com os 6 perfis e o PIN de teste (1234
// pra todos). Roda no globalSetup, depois do emulador subir. NUNCA aponta
// pro projeto real: confere FIRESTORE_EMULATOR_HOST antes de escrever.
import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { gerarSegredo, sha256Hex, COLECAO_SEGREDOS } from '../../api/_lib/pin';

export const PIN_DE_TESTE = '1234';
export const PERFIS_TESTE = ['guilherme', 'amanda', 'renata', 'vander', 'emanuella', 'lucas'] as const;

export async function semear(): Promise<void> {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('FIRESTORE_EMULATOR_HOST não está definido — recusando semear (proteção contra escrever no projeto real).');
  }
  if (!getApps().length) {
    const conta = JSON.parse(Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 ?? '', 'base64').toString('utf8'));
    initializeApp({ credential: cert({ projectId: conta.project_id, clientEmail: conta.client_email, privateKey: conta.private_key }) });
  }
  const db = getFirestore();
  const segredo = await gerarSegredo(sha256Hex(PIN_DE_TESTE));

  const lote = db.batch();
  for (const id of PERFIS_TESTE) {
    lote.set(db.collection('users').doc(id), {
      name: id.charAt(0).toUpperCase() + id.slice(1),
      role: id === 'guilherme' ? 'admin' : 'member',
      familyId: 'familia-teste',
      pinSet: true,
      photoUrl: null,
      updatedAt: Date.now(),
    });
    lote.set(db.collection(COLECAO_SEGREDOS).doc(id), segredo);
  }
  lote.set(db.collection('families').doc('familia-teste'), { name: 'Família de teste', members: [...PERFIS_TESTE], adminId: 'guilherme' });
  await lote.commit();
  console.log(`[e2e] semeado: ${PERFIS_TESTE.length} perfis, PIN ${PIN_DE_TESTE}`);
}
