// POST /api/entrar  { perfilId, pin }  ->  { token }
// Confere o PIN contra o hash forte do servidor e devolve um custom token do
// Firebase com uid igual ao id do perfil e claim `familia: true`.
// 5 erros em 15 min bloqueiam por 15 min, por perfil e por IP.
import { authAdmin, bancoAdmin } from './_lib/admin';
import { ErroApi, chaveIp, comTimeout, lerCorpo, rota, validarPerfil, validarPin } from './_lib/http';
import {
  COLECAO_SEGREDOS,
  conferirSegredo,
  exigirNaoBloqueado,
  limparErros,
  registrarErro,
  type SegredoPin,
} from './_lib/pin';

export default rota('entrar', 'POST', async (req) => {
  const corpo = lerCorpo(req);
  const perfilId = validarPerfil(corpo.perfilId);
  const pin = validarPin(corpo.pin);

  const db = bancoAdmin();
  const chavePerfil = 'perfil_' + perfilId;
  const chaves = [chavePerfil, 'ip_' + chaveIp(req)];
  await exigirNaoBloqueado(db, chaves);

  const segredoDoc = await comTimeout(db.collection(COLECAO_SEGREDOS).doc(perfilId).get());
  if (!segredoDoc.exists) {
    throw new ErroApi(409, 'pin-nao-definido', 'Este perfil ainda não tem PIN no servidor.');
  }

  const confere = await conferirSegredo(pin, segredoDoc.data() as SegredoPin);
  if (!confere) {
    const tentativasRestantes = await registrarErro(db, chaves);
    throw new ErroApi(401, 'pin-incorreto', 'PIN incorreto.', { tentativasRestantes });
  }

  await limparErros(db, chavePerfil);
  const token = await comTimeout(authAdmin().createCustomToken(perfilId, { familia: true }));
  return { token };
});
