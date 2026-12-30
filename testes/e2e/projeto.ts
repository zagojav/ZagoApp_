/**
 * Um projeto só, fixo, para toda a Fase 1: o emulador (--project), a
 * credencial falsa (project_id) e o bundle do cliente (EXPO_PUBLIC_FIREBASE_
 * PROJECT_ID, definido em `npm run e2e:build`) precisam bater — os
 * emuladores rodam em `singleProjectMode` (firebase.json), então um cliente
 * pedindo outro projectId é recusado (foi assim que o login falhava com
 * auth/invalid-custom-token: o bundle usava o projectId real do .env.local,
 * o emulador só aceitava este).
 */
export const PROJETO_E2E = 'demo-zagoapp-e2e';
