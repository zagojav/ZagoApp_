// Cliente das rotas /api (login por perfil).
//
// Web: mesma origem, caminho relativo ("/api/entrar").
// App nativo (APK): URL absoluta por EXPO_PUBLIC_API_BASE_URL. Não é segredo,
// é só o endereço do site; o padrão é a produção.
import { Platform } from 'react-native';

const BASE_NATIVA = process.env.EXPO_PUBLIC_API_BASE_URL || 'https://zago-app.vercel.app';
const TEMPO_LIMITE_MS = 10000;

export function urlDaApi(caminho: string): string {
  return Platform.OS === 'web' ? caminho : BASE_NATIVA.replace(/\/$/, '') + caminho;
}

/** Erro vindo da API (ou da rede), sempre com um código curto. */
export class ErroDaApi extends Error {
  constructor(
    public code: string,
    mensagem: string,
    public status = 0,
    public extra: Record<string, unknown> = {}
  ) {
    super(mensagem);
    this.name = 'ErroDaApi';
  }
}

export async function chamarApi<T>(caminho: string, opcoes: { metodo?: 'GET' | 'POST'; corpo?: unknown } = {}): Promise<T> {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS);
  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(caminho), {
      method: opcoes.metodo ?? 'GET',
      headers: opcoes.corpo ? { 'Content-Type': 'application/json' } : undefined,
      body: opcoes.corpo ? JSON.stringify(opcoes.corpo) : undefined,
      signal: controle.signal,
    });
  } catch (erro) {
    const abortou = (erro as Error)?.name === 'AbortError';
    throw new ErroDaApi(abortou ? 'timeout' : 'sem-conexao', abortou ? 'O servidor demorou para responder.' : 'Sem conexão.');
  } finally {
    clearTimeout(timer);
  }
  let corpo: Record<string, unknown> = {};
  try {
    corpo = (await resposta.json()) as Record<string, unknown>;
  } catch {
    // Resposta sem JSON (ex: página de erro da Vercel).
  }
  if (!resposta.ok) {
    const { erro, mensagem, ...extra } = corpo;
    throw new ErroDaApi(
      typeof erro === 'string' ? erro : `http-${resposta.status}`,
      typeof mensagem === 'string' ? mensagem : 'Erro no servidor.',
      resposta.status,
      extra
    );
  }
  return corpo as T;
}

export interface PerfilPublico {
  id: string;
  nome: string;
  fotoUrl: string | null;
  pinDefinido: boolean;
}
