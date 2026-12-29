// Fase 0: teste ponta a ponta do login por token, em PRODUÇÃO, com um perfil
// de teste temporário. Nunca usa PIN de perfil real. Não imprime PIN, hash,
// sal, token nem chave: só resultados (status, uid e claims).
//
// Passos: cria o perfil de teste -> PIN errado (401) -> PIN certo (token) ->
// troca o token no Firebase Auth -> prova que esse token NÃO abre dados da
// família -> apaga SÓ o perfil de teste e o usuário dele -> prova que a sessão
// de teste morreu -> confere que os 6 perfis reais não mudaram.
//
// Uso: node scripts/fase0/teste-token.cjs <pasta do firebase-tools>
const { randomBytes, randomInt, createHash, scryptSync } = require('node:crypto');

const PROJETO = 'zagoapp';
const SITE = 'https://zago-app.vercel.app';
const PERFIS = ['guilherme', 'amanda', 'renata', 'vander', 'emanuella', 'lucas'];
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJETO}/databases/(default)/documents`;

let falhas = 0;
const conferir = (ok, texto) => {
  console.log(ok ? '  OK   ' : '  FALHA', texto);
  if (!ok) falhas++;
};
const claimsDe = (jwt) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));

async function chaveWebPublica() {
  // A chave web do Firebase é pública (vai no bundle), mas mesmo assim não é impressa.
  const html = await (await fetch(SITE)).text();
  for (const src of html.match(/\/_expo\/static\/js\/web\/[^"]+\.js/g) || []) {
    const achou = (await (await fetch(SITE + src)).text()).match(/AIza[0-9A-Za-z_-]{35}/);
    if (achou) return achou[0];
  }
  throw new Error('Não achei a chave web pública no bundle.');
}

async function fotografarPerfisReais(cab) {
  const foto = {};
  for (const id of PERFIS) {
    const u = await (await fetch(`${BASE}/users/${id}`, { headers: cab })).json();
    const s = await (await fetch(`${BASE}/segredos_pin/${id}`, { headers: cab })).json();
    foto[id] = { usuario: u.updateTime, segredo: s.updateTime ?? null };
  }
  return foto;
}

async function main() {
  const auth = require(process.argv[2] + '/lib/auth');
  const oauth = (await auth.getAccessToken(auth.getGlobalDefaultAccount().tokens.refresh_token, [])).access_token;
  const cab = { Authorization: 'Bearer ' + oauth, 'Content-Type': 'application/json' };
  const chaveWeb = await chaveWebPublica();

  const antes = await fotografarPerfisReais(cab);

  const id = 'teste-' + Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[randomInt(36)]).join('');
  const pin = String(randomInt(10000)).padStart(4, '0');
  const pinErrado = String((Number(pin) + 1) % 10000).padStart(4, '0');
  console.log('perfil de teste criado (id aleatório, PIN aleatório não exibido)');

  // 1. Segredo do perfil de teste, com marca e prazo de 10 minutos.
  const sal = randomBytes(16);
  const sha = createHash('sha256').update(pin).digest('hex');
  const hash = scryptSync(sha, sal, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const criar = await fetch(`${BASE}/segredos_pin?documentId=${id}`, {
    method: 'POST',
    headers: cab,
    body: JSON.stringify({
      fields: {
        hash: { stringValue: hash.toString('base64') },
        sal: { stringValue: sal.toString('base64') },
        algoritmo: { stringValue: 'scrypt-sha256' },
        N: { integerValue: '16384' },
        r: { integerValue: '8' },
        p: { integerValue: '1' },
        perfilDeTeste: { booleanValue: true },
        expiraEm: { integerValue: String(Date.now() + 10 * 60 * 1000) },
      },
    }),
  });
  conferir(criar.ok, 'segredo de teste gravado');

  let idToken = null;
  let refreshToken = null;
  try {
    // 2. Não aparece na tela de seleção.
    const perfis = await (await fetch(SITE + '/api/perfis')).json();
    conferir(!perfis.perfis.some((p) => p.id === id) && perfis.perfis.length === 6, '/api/perfis mostra só os 6 reais');

    // 3. PIN errado.
    const errado = await fetch(SITE + '/api/entrar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ perfilId: id, pin: pinErrado }),
    });
    const corpoErrado = await errado.json();
    conferir(errado.status === 401 && corpoErrado.erro === 'pin-incorreto', `PIN errado recusado (401, restam ${corpoErrado.tentativasRestantes})`);

    // 4. PIN certo -> custom token assinado pela service account.
    const t0 = Date.now();
    const certo = await fetch(SITE + '/api/entrar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ perfilId: id, pin }),
    });
    const corpoCerto = await certo.json();
    conferir(certo.status === 200 && typeof corpoCerto.token === 'string', `PIN certo devolve token (${Date.now() - t0} ms)`);
    const custom = claimsDe(corpoCerto.token);
    conferir(custom.uid === id && custom.claims?.teste === true && !custom.claims?.familia, 'token: uid do teste, claim teste, SEM familia');

    // 5. O Firebase Auth aceita a assinatura (prova real da service account).
    const troca = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${chaveWeb}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: corpoCerto.token, returnSecureToken: true }),
    });
    const sessao = await troca.json();
    idToken = sessao.idToken;
    refreshToken = sessao.refreshToken;
    conferir(troca.ok && !!idToken, 'Firebase Auth aceitou a assinatura do token');
    const id1 = claimsDe(idToken);
    conferir(id1.user_id === id && id1.teste === true && id1.familia === undefined, 'sessão criada com o uid de teste');

    // 6. Esse token não abre dados da família nem finanças de ninguém.
    const cabTeste = { Authorization: 'Bearer ' + idToken };
    const leituraUsers = await fetch(`${BASE}/users/vander`, { headers: cabTeste });
    conferir(leituraUsers.status === 403, 'token de teste NÃO lê users/vander (403)');
    const leituraLista = await fetch(`${BASE}/shopping_lists/mercado`, { headers: cabTeste });
    conferir(leituraLista.status === 403, 'token de teste NÃO lê shopping_lists (403)');
    const leituraSegredo = await fetch(`${BASE}/segredos_pin/${id}`, { headers: cabTeste });
    conferir(leituraSegredo.status === 403, 'token de teste NÃO lê o próprio segredo (403)');

    // 6b. /api/alterar-pin: PIN atual errado recusa; certo troca; o novo entra e o antigo não.
    const pinNovo = String((Number(pin) + 5000) % 10000).padStart(4, '0');
    const post = (rotaApi, corpo) =>
      fetch(SITE + rotaApi, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const altErrado = await post('/api/alterar-pin', { perfilId: id, pinAtual: pinErrado, pinNovo });
    conferir(altErrado.status === 401, 'alterar-pin com PIN atual errado recusado (401)');
    const altCerto = await post('/api/alterar-pin', { perfilId: id, pinAtual: pin, pinNovo });
    conferir(altCerto.status === 200, 'alterar-pin com PIN atual certo troca (200)');
    conferir((await post('/api/entrar', { perfilId: id, pin: pinNovo })).status === 200, 'PIN novo entra');
    conferir((await post('/api/entrar', { perfilId: id, pin })).status === 401, 'PIN antigo não entra mais');
  } finally {
    // 7. Limpeza: SÓ o que este teste criou.
    const apagaSegredo = await fetch(`${BASE}/segredos_pin/${id}`, { method: 'DELETE', headers: cab });
    conferir(apagaSegredo.ok, 'segredo de teste apagado');
    const apagaTent = await fetch(`${BASE}/tentativas_pin/perfil_${id}`, { method: 'DELETE', headers: cab });
    conferir(apagaTent.ok, 'contador de tentativas do teste apagado');
    const apagaUser = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${PROJETO}/accounts:delete`, {
      method: 'POST',
      headers: { ...cab, 'x-goog-user-project': PROJETO },
      body: JSON.stringify({ localId: id }),
    });
    conferir(apagaUser.ok, 'usuário de teste apagado do Firebase Auth');
  }

  // 8. A sessão de teste morreu: renovar falha e entrar de novo falha.
  if (refreshToken) {
    const renovar = await fetch(`https://securetoken.googleapis.com/v1/token?key=${chaveWeb}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(refreshToken),
    });
    const r = await renovar.json();
    conferir(!renovar.ok, `renovar a sessão de teste falha (${r.error?.message})`);
  }
  const deNovo = await fetch(SITE + '/api/entrar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ perfilId: id, pin: '0000' }),
  });
  conferir(deNovo.status === 409, 'entrar de novo com o perfil de teste falha (409)');

  // 9. Os 6 perfis reais não mudaram (mesmo updateTime em users e segredos).
  const depois = await fotografarPerfisReais(cab);
  for (const p of PERFIS) {
    conferir(JSON.stringify(antes[p]) === JSON.stringify(depois[p]) && !!depois[p].segredo, `${p}: intacto`);
  }

  console.log(falhas === 0 ? '\nTUDO OK' : `\n${falhas} FALHA(S)`);
  process.exit(falhas === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('ERRO', e.message);
  process.exit(1);
});
