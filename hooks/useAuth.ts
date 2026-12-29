import type { User } from 'firebase/auth';
import { useSessao } from '@/context/SessaoContext';

interface UseAuthResult {
  user: User | null;
  loading: boolean;
  error: Error | null;
}

// Mantido pela compatibilidade: a sessão agora vem do SessaoContext (um
// listener só para o app todo). O login anônimo não é mais feito aqui; o
// usuário entra pelo PIN, que o servidor confere (/api/entrar).
export function useAuth(): UseAuthResult {
  const { usuario, carregando, erro } = useSessao();
  return { user: usuario, loading: carregando, error: erro };
}
