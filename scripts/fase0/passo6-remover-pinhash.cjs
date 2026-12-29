// Fase 0, PASSO 6 (NÃO rodar antes do passo 5): apaga o campo `pinHash` dos
// documentos users/{id}, que hoje qualquer membro da família consegue ler.
// Depois disso o hash do PIN existe SÓ em segredos_pin (só o servidor lê).
//
// Pré-requisitos (o script confere os dois primeiros sozinho):
//  1. backup feito com scripts/fase0/backup-users.cjs (passe o arquivo);
//  2. todo perfil com pinHash tem segredo em segredos_pin;
//  3. TODOS os Androids já estão no APK novo (o APK antigo confere o PIN
//     por este campo e pararia de entrar);
//  4. em seguida, trocar MANTER_PIN_LEGADO para false em api/_lib/transicao.ts.
//
// Sem --confirmar ele só mostra o que faria.
// Uso: node scripts/fase0/passo6-remover-pinhash.cjs <pasta do firebase-tools> <arquivo de backup> [--confirmar]
const fs = require('node:fs');

const PROJETO = 'zagoapp';
const PERFIS = ['guilherme', 'amanda', 'renata', 'vander', 'emanuella', 'lucas'];
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJETO}/databases/(default)/documents`;

async function main() {
  const [pastaFt, arquivoBackup] = process.argv.slice(2);
  const confirmar = process.argv.includes('--confirmar');
  if (!arquivoBackup || !fs.existsSync(arquivoBackup)) throw new Error('Backup não encontrado. Rode backup-users.cjs antes.');
  const backup = JSON.parse(fs.readFileSync(arquivoBackup, 'utf8'));
  if ((backup.colecoes?.users || []).length < PERFIS.length) throw new Error('Backup incompleto.');

  const auth = require(pastaFt + '/lib/auth');
  const token = (await auth.getAccessToken(auth.getGlobalDefaultAccount().tokens.refresh_token, [])).access_token;
  const cab = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };

  for (const id of PERFIS) {
    const usuario = await (await fetch(`${BASE}/users/${id}`, { headers: cab })).json();
    const temHash = typeof usuario.fields?.pinHash?.stringValue === 'string';
    const segredo = await fetch(`${BASE}/segredos_pin/${id}`, { headers: cab });
    if (temHash && !segredo.ok) {
      console.log(id.padEnd(10), 'PULADO: tem pinHash mas não tem segredo no servidor');
      continue;
    }
    if (!temHash) {
      console.log(id.padEnd(10), 'nada a fazer');
      continue;
    }
    if (!confirmar) {
      console.log(id.padEnd(10), 'removeria pinHash (rode com --confirmar)');
      continue;
    }
    // updateMask com o campo e sem valor no corpo = apaga só esse campo.
    const resp = await fetch(`${BASE}/users/${id}?updateMask.fieldPaths=pinHash&currentDocument.exists=true`, {
      method: 'PATCH',
      headers: cab,
      body: JSON.stringify({ fields: {} }),
    });
    console.log(id.padEnd(10), resp.ok ? 'pinHash removido' : `ERRO ${resp.status}`);
  }
}

main().catch((e) => {
  console.error('ERRO', e.message);
  process.exit(1);
});
