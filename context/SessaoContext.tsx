// Sessão do Firebase Auth, compartilhada pelo app inteiro (um listener só).
//
// Depois do passo 4 da Fase 0, sessão válida = token do próprio perfil
// (uid 'vander', 'amanda'...), emitido por /api/entrar. Uma sessão anônima
// antiga que ainda esteja salva no aparelho é encerrada aqui: a pessoa volta
// para a seleção e entra de novo com o PIN (uma vez só).
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth } from '@/services/firebase';
import { withTimeout } from '@/utils/withTimeout';
import { PERSON_ORDER } from '@/constants/personProfiles';
import type { PersonId } from '@/types/database';

interface Sessao {
  usuario: User | null;
  /** Perfil dono da sessão (o uid do token), ou null se ninguém entrou. */
  perfilDaSessao: PersonId | null;
  carregando: boolean;
  erro: Error | null;
}

const SessaoContext = createContext<Sessao>({ usuario: null, perfilDaSessao: null, carregando: true, erro: null });

function perfilDoUsuario(usuario: User | null): PersonId | null {
  if (!usuario || usuario.isAnonymous) return null;
  return (PERSON_ORDER as readonly string[]).includes(usuario.uid) ? (usuario.uid as PersonId) : null;
}

export function SessaoProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<User | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<Error | null>(null);

  useEffect(() => {
    // Rede de segurança do Safari: se o Auth nunca ficar pronto, mostra erro
    // em vez de carregar para sempre.
    withTimeout(auth.authStateReady(), 10000, 'Não foi possível iniciar a sessão. Tente recarregar a página.').catch(
      (e: unknown) => {
        setErro(e instanceof Error ? e : new Error(String(e)));
        setCarregando(false);
      }
    );
    const cancelar = onAuthStateChanged(auth, (atual) => {
      if (atual && !perfilDoUsuario(atual)) {
        // Sessão anônima antiga (ou desconhecida): encerra sem apagar nada do banco.
        signOut(auth).catch((e) => console.error('[AUTH]', JSON.stringify({ etapa: 'sair-legado', codigo: e?.code })));
        setUsuario(null);
        setCarregando(false);
        return;
      }
      setUsuario(atual);
      setCarregando(false);
    });
    return cancelar;
  }, []);

  const valor = useMemo<Sessao>(
    () => ({ usuario, perfilDaSessao: perfilDoUsuario(usuario), carregando, erro }),
    [usuario, carregando, erro]
  );
  return <SessaoContext.Provider value={valor}>{children}</SessaoContext.Provider>;
}

export function useSessao(): Sessao {
  return useContext(SessaoContext);
}

/** Sai do perfil: encerra o token. Não apaga nenhum dado. */
export async function sairDaSessao(): Promise<void> {
  await signOut(auth);
}
