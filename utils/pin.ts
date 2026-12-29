import * as Crypto from 'expo-crypto';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/services/firebase';
import { withTimeout } from '@/utils/withTimeout';
import type { PersonId } from '@/types/database';

export async function hashPin(pin: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, pin);
}

/** Tempo máximo para o servidor confirmar a gravação do PIN. */
const TEMPO_LIMITE_GRAVACAO_MS = 10000;

/**
 * Espera o login anônimo terminar antes de gravar. Sem isso, uma gravação
 * feita logo ao abrir o app pode sair sem usuário e ser negada pelas regras.
 */
async function aguardarSessao(): Promise<void> {
  await withTimeout(auth.authStateReady(), TEMPO_LIMITE_GRAVACAO_MS, 'Sessão demorou para ficar pronta.');
  if (!auth.currentUser) {
    throw Object.assign(new Error('Nenhum usuário autenticado.'), { code: 'auth/no-current-user' });
  }
}

/**
 * Grava o hash do PIN no documento `users/{perfilId}` com updateDoc.
 * `marcarPinSet` liga o `pinSet` (primeira criação); na troca de PIN em
 * Configurações ele já está ligado e não precisa ir junto.
 */
export async function salvarPin(perfilId: PersonId, pin: string, marcarPinSet: boolean): Promise<void> {
  await aguardarSessao();
  const pinHash = await hashPin(pin);
  await withTimeout(
    updateDoc(doc(db, 'users', perfilId), {
      pinHash,
      ...(marcarPinSet ? { pinSet: true } : {}),
      updatedAt: serverTimestamp(),
    }),
    TEMPO_LIMITE_GRAVACAO_MS,
    'O servidor não respondeu a tempo.'
  );
}

export interface ErroPinTraduzido {
  /** Texto amigável para a família. */
  mensagem: string;
  /** Código técnico curto (ex: permission-denied), mostrado em letra pequena. */
  codigo: string;
}

/**
 * Converte qualquer erro do Firebase numa mensagem por tipo e loga com o
 * prefixo [PIN]. O log leva só código e mensagem técnica: nunca o PIN,
 * nunca o hash, nunca o nome da pessoa.
 */
export function traduzirErroPin(erro: unknown, etapa: string): ErroPinTraduzido {
  const bruto = erro as { code?: unknown; message?: unknown } | null;
  const codigoBruto = typeof bruto?.code === 'string' ? bruto.code : 'desconhecido';
  // O Firestore manda "permission-denied"; o Auth manda "auth/xyz". Fica só a parte final.
  const codigo = codigoBruto.replace(/^firestore\//, '');
  const mensagemTecnica = typeof bruto?.message === 'string' ? bruto.message : String(erro);

  console.error('[PIN]', JSON.stringify({ etapa, codigo, mensagem: mensagemTecnica }));

  if (codigo === 'permission-denied') {
    return { mensagem: 'Sem permissão pra salvar. Avise o Zago.', codigo };
  }
  if (codigo === 'unavailable' || codigo === 'timeout' || codigo === 'deadline-exceeded' || codigo === 'auth/network-request-failed') {
    return { mensagem: 'Sem conexão com o servidor. Tente de novo.', codigo };
  }
  if (codigo === 'unauthenticated' || codigo === 'auth/no-current-user' || codigo.startsWith('auth/')) {
    return { mensagem: 'Sessão expirou. Recarregue o app.', codigo };
  }
  return { mensagem: 'Erro inesperado.', codigo };
}
