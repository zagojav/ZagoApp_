import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, initializeAuth, getAuth, type Auth, type Persistence } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { firebaseConfig } from './firebaseConfig';

// Fase 1 da missão de QA (testes E2E contra o emulador): só liga com a
// variável explícita, nunca em produção. O projectId continua o mesmo do
// .env.local — o emulador roda isolado na máquina, não encosta em dado real.
const USAR_EMULADOR = process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATOR === '1';

// getReactNativePersistence exists at runtime — Metro correctly resolves the
// SDK's "react-native"-conditioned build — but isn't declared in either
// `firebase/auth`'s or `@firebase/auth`'s public .d.ts: both list a generic
// `types` entry before their `react-native` branch in package.json `exports`,
// so TypeScript's declaration resolution never reaches it. Pull the value in
// via require() to sidestep type resolution for just this one symbol.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const getReactNativePersistence: (storage: typeof AsyncStorage) => Persistence =
  require('firebase/auth').getReactNativePersistence;

export const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

let authInstance: Auth;
try {
  authInstance = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch {
  // initializeAuth throws "auth/already-initialized" when this module is
  // re-evaluated by Fast Refresh — fall back to the existing instance.
  authInstance = getAuth(app);
}
export const auth: Auth = authInstance;

export const db: Firestore = getFirestore(app);

if (USAR_EMULADOR) {
  // Fast Refresh reavalia este módulo; conectar de novo no mesmo app dá erro.
  try {
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  } catch {
    // já conectado
  }
  try {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  } catch {
    // já conectado
  }
}
