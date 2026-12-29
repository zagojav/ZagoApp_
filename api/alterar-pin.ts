// POST /api/alterar-pin  { perfilId, pinAtual, pinNovo }  ->  { ok: true }
// Exige o PIN atual. Erro no PIN atual conta no mesmo limite do /api/entrar.
import { bancoAdmin } from './_lib/admin';
import { ErroApi, chaveIp, comTimeout, lerCorpo, rota, validarPerfil, validarPin } from './_lib/http';
import {
  COLECAO_SEGREDOS,
  conferirSegredo,
  exigirNaoBloqueado,
  gerarSegredo,
  limparErros,
  marcaDeTempo,
  registrarErro,
  sha256Hex,
  type SegredoPin,
} from './_lib/pin';
import { MANTER_PIN_LEGADO } from './_lib/transicao';

export default rota('alterar-pin', 'POST', async (req) => {
  const corpo = lerCorpo(req);
  const perfilId = validarPerfil(corpo.perfilId);
  const pinAtual = validarPin(corpo.pinAtual, 'pinAtual');
  const pinNovo = validarPin(corpo.pinNovo, 'pinNovo');

  const db = bancoAdmin();
  const chavePerfil = 'perfil_' + perfilId;
  const chaves = [chavePerfil, 'ip_' + chaveIp(req)];
  await exigirNaoBloqueado(db, chaves);

  const refSegredo = db.collection(COLECAO_SEGREDOS).doc(perfilId);
  const segredoDoc = await comTimeout(refSegredo.get());
  if (!segredoDoc.exists) {
    throw new ErroApi(409, 'pin-nao-definido', 'Este perfil ainda não tem PIN no servidor.');
  }
  if (!(await conferirSegredo(pinAtual, segredoDoc.data() as SegredoPin))) {
    const tentativasRestantes = await registrarErro(db, chaves);
    throw new ErroApi(401, 'pin-incorreto', 'PIN atual incorreto.', { tentativasRestantes });
  }

  const sha = sha256Hex(pinNovo);
  const segredo = await gerarSegredo(sha);
  const lote = db.batch();
  lote.set(refSegredo, { ...segredo, atualizadoEm: marcaDeTempo() });
  if (MANTER_PIN_LEGADO) {
    lote.update(db.collection('users').doc(perfilId), { pinHash: sha, updatedAt: marcaDeTempo() });
  }
  await comTimeout(lote.commit());
  await limparErros(db, chavePerfil);
  return { ok: true };
});
