// Fase 0, passo 2: copia o sha256 que já existe em users/{id}.pinHash para
// segredos_pin/{id} como scrypt(sha256) com sal. Ninguém redigita o PIN.
//
// • Não apaga nem altera users/{id} (o app antigo continua conferindo por lá).
// • Não sobrescreve segredo que já existe (precondição "não existe").
// • Não imprime hash, sal nem token: só o id e o que aconteceu.
// • Usa o login do Firebase CLI de quem roda (firebase login), via REST.
//
// Uso: node scripts/fase0/migrar-segredos.cjs <pasta do firebase-tools>
const { randomBytes, scryptSync } = require('node:crypto');

const PROJETO = 'zagoapp';
const PERFIS = ['guilherme', 'amanda', 'renata', 'vander', 'emanuella', 'lucas'];
// Precisa bater com api/_lib/pin.ts.
const PARAMETROS = { N: 16384, r: 8, p: 1 };
const TAMANHO = 64;
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJETO}/databases/(default)/documents`;

async function tokenDoCli(pastaFirebaseTools) {
  const auth = require(pastaFirebaseTools + '/lib/auth');
  const conta = auth.getGlobalDefaultAccount();
  if (!conta) throw new Error('Firebase CLI sem login. Rode: npx firebase-tools login');
  return (await auth.getAccessToken(conta.tokens.refresh_token, [])).access_token;
}

async function main() {
  const token = await tokenDoCli(process.argv[2]);
  const cab = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  for (const id of PERFIS) {
    const usuario = await (await fetch(`${BASE}/users/${id}`, { headers: cab })).json();
    const sha = usuario.fields?.pinHash?.stringValue;
    if (!sha || !/^[0-9a-f]{64}$/.test(sha)) {
      console.log(id.padEnd(10), 'sem PIN no formato antigo (nada a migrar)');
      continue;
    }
    const sal = randomBytes(16);
    const hash = scryptSync(sha, sal, TAMANHO, { ...PARAMETROS, maxmem: 64 * 1024 * 1024 });
    const corpo = {
      fields: {
        hash: { stringValue: hash.toString('base64') },
        sal: { stringValue: sal.toString('base64') },
        algoritmo: { stringValue: 'scrypt-sha256' },
        N: { integerValue: String(PARAMETROS.N) },
        r: { integerValue: String(PARAMETROS.r) },
        p: { integerValue: String(PARAMETROS.p) },
        migradoDoLegado: { booleanValue: true },
        atualizadoEm: { timestampValue: new Date().toISOString() },
      },
    };
    const resp = await fetch(`${BASE}/segredos_pin?documentId=${id}`, {
      method: 'POST', // createDocument: falha se já existir, então nunca sobrescreve
      headers: cab,
      body: JSON.stringify(corpo),
    });
    if (resp.ok) console.log(id.padEnd(10), 'migrado');
    else if (resp.status === 409) console.log(id.padEnd(10), 'já existia (mantido)');
    else console.log(id.padEnd(10), 'ERRO', resp.status, (await resp.json()).error?.status);
  }
}

main().catch((e) => {
  console.error('ERRO', e.message);
  process.exit(1);
});
