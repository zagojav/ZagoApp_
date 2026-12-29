// Fase 0, antes do passo 6: backup em JSON da coleção `users` (e da
// `segredos_pin`) FORA da pasta do projeto e fora do git.
// O arquivo contém hashes: não envie para ninguém, não suba no git.
// Não imprime conteúdo: só o caminho e quantos documentos foram salvos.
//
// Uso: node scripts/fase0/backup-users.cjs <pasta do firebase-tools> <pasta de destino>
const fs = require('node:fs');
const path = require('node:path');

const PROJETO = 'zagoapp';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJETO}/databases/(default)/documents`;

async function main() {
  const [pastaFt, destino] = process.argv.slice(2);
  if (!destino) throw new Error('Informe a pasta de destino.');
  const raizProjeto = path.resolve(__dirname, '..', '..');
  const alvo = path.resolve(destino).toLowerCase() + path.sep;
  if (alvo.startsWith(raizProjeto.toLowerCase() + path.sep)) {
    throw new Error('O backup não pode ficar dentro da pasta do projeto.');
  }
  const auth = require(pastaFt + '/lib/auth');
  const token = (await auth.getAccessToken(auth.getGlobalDefaultAccount().tokens.refresh_token, [])).access_token;
  const cab = { Authorization: 'Bearer ' + token };
  const copia = { criadoEm: new Date().toISOString(), projeto: PROJETO, colecoes: {} };
  for (const colecao of ['users', 'segredos_pin']) {
    const resp = await (await fetch(`${BASE}/${colecao}?pageSize=100`, { headers: cab })).json();
    copia.colecoes[colecao] = resp.documents || [];
  }
  fs.mkdirSync(destino, { recursive: true });
  const arquivo = path.join(destino, `backup-users-${copia.criadoEm.slice(0, 10)}.json`);
  fs.writeFileSync(arquivo, JSON.stringify(copia, null, 2));
  console.log('backup salvo em', arquivo);
  for (const [c, docs] of Object.entries(copia.colecoes)) console.log(' ', c, docs.length, 'documentos');
}

main().catch((e) => {
  console.error('ERRO', e.message);
  process.exit(1);
});
