// Firebase Admin SDK, só no servidor (funções da Vercel).
// Pastas e arquivos começando com "_" dentro de /api não viram rota.
//
// A instância fica no escopo do módulo: a Vercel reaproveita o mesmo processo
// entre chamadas "quentes", então o Admin é criado uma vez só (checklist 25).
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export class ErroConfiguracao extends Error {
  codigo = 'servidor-sem-chave';
}

let appAdmin: App | null = null;

function iniciar(): App {
  if (appAdmin) return appAdmin;
  const existente = getApps()[0];
  if (existente) {
    appAdmin = existente;
    return appAdmin;
  }
  const base64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (!base64) throw new ErroConfiguracao('FIREBASE_SERVICE_ACCOUNT_BASE64 não está definida.');
  let credencial: { project_id: string; client_email: string; private_key: string };
  try {
    credencial = JSON.parse(Buffer.from(base64, 'base64').toString('utf8'));
  } catch {
    // Nunca logar o conteúdo: só que não deu para ler.
    throw new ErroConfiguracao('FIREBASE_SERVICE_ACCOUNT_BASE64 não é um JSON válido.');
  }
  appAdmin = initializeApp({
    credential: cert({
      projectId: credencial.project_id,
      clientEmail: credencial.client_email,
      privateKey: credencial.private_key,
    }),
  });
  return appAdmin;
}

export function bancoAdmin(): Firestore {
  return getFirestore(iniciar());
}

export function authAdmin(): Auth {
  return getAuth(iniciar());
}
