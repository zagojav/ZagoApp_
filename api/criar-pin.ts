// POST /api/criar-pin  { perfilId, pin }  ->  { token }
// Só funciona para perfil que AINDA NÃO tem PIN (nem no servidor, nem no
// documento antigo). Depois disso, trocar exige o PIN atual (/api/alterar-pin).
import { authAdmin, bancoAdmin } from './_lib/admin';
import { ErroApi, comTimeout, lerCorpo, rota, validarPerfil, validarPin } from './_lib/http';
import { COLECAO_SEGREDOS, gerarSegredo, marcaDeTempo, sha256Hex } from './_lib/pin';
import { MANTER_PIN_LEGADO } from './_lib/transicao';

export default rota('criar-pin', 'POST', async (req) => {
  const corpo = lerCorpo(req);
  const perfilId = validarPerfil(corpo.perfilId);
  const pin = validarPin(corpo.pin);

  const db = bancoAdmin();
  const refSegredo = db.collection(COLECAO_SEGREDOS).doc(perfilId);
  const refUsuario = db.collection('users').doc(perfilId);
  const sha = sha256Hex(pin);
  const segredo = await gerarSegredo(sha);

  // Transação: dois aparelhos criando ao mesmo tempo não sobrescrevem um ao outro.
  await comTimeout(
    db.runTransaction(async (tx) => {
      const [docSegredo, docUsuario] = await tx.getAll(refSegredo, refUsuario);
      if (!docUsuario.exists) throw new ErroApi(404, 'perfil-nao-encontrado', 'Perfil não encontrado.');
      if (docSegredo.exists || docUsuario.get('pinSet') === true) {
        throw new ErroApi(409, 'pin-ja-existe', 'Este perfil já tem PIN.');
      }
      tx.set(refSegredo, { ...segredo, atualizadoEm: marcaDeTempo() });
      tx.update(refUsuario, {
        pinSet: true,
        // Enquanto houver APK antigo em uso, ele ainda confere o PIN por este campo.
        pinHash: MANTER_PIN_LEGADO ? sha : null,
        updatedAt: marcaDeTempo(),
      });
    })
  );

  const token = await comTimeout(authAdmin().createCustomToken(perfilId, { familia: true }));
  return { token };
});
