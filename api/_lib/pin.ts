// Hash forte do PIN e limite de tentativas. Tudo em coleções que as regras
// do Firestore negam ao app (sem `match` = negado); só o Admin SDK acessa.
//
//  segredos_pin/{perfilId}  -> { hash, sal, algoritmo, N, r, p, atualizadoEm }
//  tentativas_pin/{chave}   -> { erros, ultimoErroEm, bloqueadoAte }
//
// O hash é scrypt(sha256(PIN)). O sha256 no meio permite migrar os hashes
// que já existem em users/{id}.pinHash sem ninguém redigitar o PIN.
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { ErroApi, comTimeout } from './http';

const scrypt = promisify(scryptCb) as (senha: string, sal: Buffer, tamanho: number, opcoes: object) => Promise<Buffer>;

const PARAMETROS = { N: 16384, r: 8, p: 1 };
const TAMANHO = 64;

export const COLECAO_SEGREDOS = 'segredos_pin';
const COLECAO_TENTATIVAS = 'tentativas_pin';

export const MAX_ERROS = 5;
export const BLOQUEIO_MS = 15 * 60 * 1000;

/** Mesmo formato que o app grava hoje em users.pinHash (hex minúsculo). */
export function sha256Hex(pin: string): string {
  return createHash('sha256').update(pin).digest('hex');
}

export interface SegredoPin {
  hash: string;
  sal: string;
  algoritmo: 'scrypt-sha256';
  N: number;
  r: number;
  p: number;
}

/** Gera o segredo a partir do sha256 em hex (do PIN digitado ou do legado). */
export async function gerarSegredo(sha256DoPin: string): Promise<SegredoPin> {
  const sal = randomBytes(16);
  const hash = await scrypt(sha256DoPin, sal, TAMANHO, PARAMETROS);
  return { hash: hash.toString('base64'), sal: sal.toString('base64'), algoritmo: 'scrypt-sha256', ...PARAMETROS };
}

export async function conferirSegredo(pin: string, segredo: SegredoPin): Promise<boolean> {
  const esperado = Buffer.from(segredo.hash, 'base64');
  const obtido = await scrypt(sha256Hex(pin), Buffer.from(segredo.sal, 'base64'), esperado.length, {
    N: segredo.N,
    r: segredo.r,
    p: segredo.p,
  });
  return obtido.length === esperado.length && timingSafeEqual(obtido, esperado);
}

/** Barra a tentativa se o perfil OU o IP estiver bloqueado. */
export async function exigirNaoBloqueado(db: Firestore, chaves: string[]): Promise<void> {
  const docs = await comTimeout(db.getAll(...chaves.map((c) => db.collection(COLECAO_TENTATIVAS).doc(c))));
  const agora = Date.now();
  const maiorBloqueio = Math.max(0, ...docs.map((d) => (d.get('bloqueadoAte') as number | undefined) ?? 0));
  if (maiorBloqueio > agora) {
    throw new ErroApi(429, 'bloqueado', 'Muitas tentativas erradas. Espere um pouco.', {
      tentarEmSegundos: Math.ceil((maiorBloqueio - agora) / 1000),
    });
  }
}

/** Soma um erro em cada chave; na 5ª dentro de 15 min, bloqueia por 15 min. */
export async function registrarErro(db: Firestore, chaves: string[]): Promise<number> {
  const agora = Date.now();
  let restantes = MAX_ERROS;
  await comTimeout(
    db.runTransaction(async (tx) => {
      const refs = chaves.map((c) => db.collection(COLECAO_TENTATIVAS).doc(c));
      const docs = await tx.getAll(...refs);
      docs.forEach((d, i) => {
        const ultimo = (d.get('ultimoErroEm') as number | undefined) ?? 0;
        const anteriores = agora - ultimo > BLOQUEIO_MS ? 0 : ((d.get('erros') as number | undefined) ?? 0);
        const erros = anteriores + 1;
        const bloqueia = erros >= MAX_ERROS;
        tx.set(refs[i], {
          erros: bloqueia ? 0 : erros,
          ultimoErroEm: agora,
          bloqueadoAte: bloqueia ? agora + BLOQUEIO_MS : 0,
        });
        restantes = Math.min(restantes, bloqueia ? 0 : MAX_ERROS - erros);
      });
    })
  );
  return restantes;
}

/** Acerto zera o contador do perfil. O do IP só decai com o tempo. */
export async function limparErros(db: Firestore, chavePerfil: string): Promise<void> {
  await comTimeout(db.collection(COLECAO_TENTATIVAS).doc(chavePerfil).delete());
}

export function marcaDeTempo() {
  return FieldValue.serverTimestamp();
}
