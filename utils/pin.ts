import { signInWithCustomToken } from 'firebase/auth';
import { auth } from '@/services/firebase';
import { chamarApi } from '@/services/api';
import { withTimeout } from '@/utils/withTimeout';
import type { PersonId } from '@/types/database';

// Fase 0: o PIN é conferido no SERVIDOR (/api/entrar). O app não lê mais o
// hash de ninguém; só recebe um token de login do próprio perfil.

const TEMPO_LIMITE_MS = 10000;

async function entrarComToken(token: string): Promise<void> {
  await withTimeout(signInWithCustomToken(auth, token), TEMPO_LIMITE_MS, 'O login demorou para responder.');
}

/** Confere o PIN no servidor e entra no perfil. */
export async function entrarComPin(perfilId: PersonId, pin: string): Promise<void> {
  const { token } = await chamarApi<{ token: string }>('/api/entrar', { metodo: 'POST', corpo: { perfilId, pin } });
  await entrarComToken(token);
}

/** Cria o primeiro PIN (só funciona se o perfil ainda não tem) e já entra. */
export async function criarPin(perfilId: PersonId, pin: string): Promise<void> {
  const { token } = await chamarApi<{ token: string }>('/api/criar-pin', { metodo: 'POST', corpo: { perfilId, pin } });
  await entrarComToken(token);
}

/** Troca o PIN; exige o atual. */
export async function alterarPin(perfilId: PersonId, pinAtual: string, pinNovo: string): Promise<void> {
  await chamarApi('/api/alterar-pin', { metodo: 'POST', corpo: { perfilId, pinAtual, pinNovo } });
}

export interface ErroPinTraduzido {
  /** Texto amigável para a família. */
  mensagem: string;
  /** Código técnico curto (ex: pin-incorreto), mostrado em letra pequena. */
  codigo: string;
}

function minutos(segundos: unknown): number {
  return Math.max(1, Math.ceil((typeof segundos === 'number' ? segundos : 900) / 60));
}

/**
 * Converte qualquer erro (API, rede, Firebase) numa mensagem por tipo e loga
 * com o prefixo [PIN]. O log leva só código e mensagem técnica: nunca o PIN,
 * nunca o hash, nunca o token.
 */
export function traduzirErroPin(erro: unknown, etapa: string): ErroPinTraduzido {
  const bruto = erro as { code?: unknown; message?: unknown; extra?: Record<string, unknown> } | null;
  const codigoBruto = typeof bruto?.code === 'string' ? bruto.code : 'desconhecido';
  const codigo = codigoBruto.replace(/^firestore\//, '');
  const mensagemTecnica = typeof bruto?.message === 'string' ? bruto.message : String(erro);
  const extra = bruto?.extra ?? {};

  console.error('[PIN]', JSON.stringify({ etapa, codigo, mensagem: mensagemTecnica }));

  switch (codigo) {
    case 'pin-incorreto': {
      const restam = extra.tentativasRestantes;
      return {
        mensagem:
          typeof restam === 'number' && restam <= 2
            ? `PIN incorreto. ${restam === 1 ? 'Resta 1 tentativa' : `Restam ${restam} tentativas`}.`
            : 'PIN incorreto. Tente de novo.',
        codigo,
      };
    }
    case 'bloqueado':
      return { mensagem: `Muitas tentativas erradas. Tente de novo em ${minutos(extra.tentarEmSegundos)} min.`, codigo };
    case 'pin-ja-existe':
      return { mensagem: 'Este perfil já tem PIN. Volte e entre com ele.', codigo };
    case 'pin-nao-definido':
      return { mensagem: 'Este perfil ainda não tem PIN. Avise o Zago.', codigo };
    case 'servidor-sem-chave':
    case 'permission-denied':
      return { mensagem: 'Sem permissão pra salvar. Avise o Zago.', codigo };
    case 'sem-conexao':
    case 'timeout':
    case 'unavailable':
    case 'deadline-exceeded':
    case 'auth/network-request-failed':
      return { mensagem: 'Sem conexão com o servidor. Tente de novo.', codigo };
    case 'dados-invalidos':
      return { mensagem: 'O PIN precisa ter 4 números.', codigo };
  }
  if (codigo === 'unauthenticated' || codigo.startsWith('auth/')) {
    return { mensagem: 'Sessão expirou. Recarregue o app.', codigo };
  }
  return { mensagem: 'Erro inesperado.', codigo };
}
