// POST /api/entrar  { perfilId, pin }  ->  { token }
// Confere o PIN contra o hash forte do servidor e devolve um custom token do
// Firebase com uid igual ao id do perfil e claim `familia: true`.
// Limite: 5 erros em 15 min bloqueiam o perfil; 15 erros bloqueiam o IP (15 min).
//
// Perfil de teste (teste-xxxxxxxxxxxx): só existe se o segredo dele tiver
// `perfilDeTeste: true` e `expiraEm` no futuro. O token dele NÃO tem a claim
// `familia`, então não abre nada da família quando as regras finais entrarem.
import { authAdmin, bancoAdmin } from './_lib/admin';
import { ErroApi, chaveIp, comTimeout, lerCorpo, rota, validarPerfilOuTeste, validarPin } from './_lib/http';
import {
  COLECAO_SEGREDOS,
  chavesDeTentativa,
  conferirSegredo,
  exigirNaoBloqueado,
  limparErros,
  registrarErro,
  type SegredoPin,
} from './_lib/pin';

export default rota('entrar', 'POST', async (req) => {
  const corpo = lerCorpo(req);
  const { id: perfilId, teste } = validarPerfilOuTeste(corpo.perfilId);
  const pin = validarPin(corpo.pin);

  const db = bancoAdmin();
  const chaves = chavesDeTentativa(perfilId, chaveIp(req));
  await exigirNaoBloqueado(db, chaves);

  const segredoDoc = await comTimeout(db.collection(COLECAO_SEGREDOS).doc(perfilId).get());
  if (!segredoDoc.exists) {
    throw new ErroApi(409, 'pin-nao-definido', 'Este perfil ainda não tem PIN no servidor.');
  }
  if (teste) {
    const expiraEm = segredoDoc.get('expiraEm') as number | undefined;
    if (segredoDoc.get('perfilDeTeste') !== true || !expiraEm || expiraEm < Date.now()) {
      throw new ErroApi(400, 'dados-invalidos', 'Perfil inválido.');
    }
  }

  const confere = await conferirSegredo(pin, segredoDoc.data() as SegredoPin);
  if (!confere) {
    const tentativasRestantes = await registrarErro(db, chaves);
    throw new ErroApi(401, 'pin-incorreto', 'PIN incorreto.', { tentativasRestantes });
  }

  await limparErros(db, perfilId);
  const token = await comTimeout(authAdmin().createCustomToken(perfilId, teste ? { teste: true } : { familia: true }));
  return { token };
});
