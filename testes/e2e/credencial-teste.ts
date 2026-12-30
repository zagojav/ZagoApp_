// Credencial FALSA do Firebase Admin, só para os testes E2E: o Admin SDK
// exige uma "service account" para iniciar, mas contra o emulador (Fase 1)
// ninguém confere a assinatura de verdade — só precisa ser uma chave RSA
// válida de verdade (pra o SDK conseguir assinar o custom token). Nunca usar
// isso contra o projeto real; o emulador roda isolado na máquina.
import { generateKeyPairSync } from 'node:crypto';
import { PROJETO_E2E } from './projeto';

export function gerarCredencialBase64(): string {
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
  });
  const conta = {
    project_id: PROJETO_E2E,
    client_email: 'e2e-teste@example.com',
    private_key: privateKey,
  };
  return Buffer.from(JSON.stringify(conta)).toString('base64');
}
