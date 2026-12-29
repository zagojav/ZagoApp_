import { useCallback, useEffect, useState } from 'react';
import { chamarApi, type PerfilPublico } from '@/services/api';

// Lista da tela de seleção, vinda de /api/perfis (antes do login o app não
// lê o banco). Cache em memória: a tela de PIN reaproveita sem nova chamada.
let cache: PerfilPublico[] | null = null;

export function usePerfisPublicos() {
  const [perfis, setPerfis] = useState<PerfilPublico[]>(cache ?? []);
  const [carregando, setCarregando] = useState(cache === null);
  const [erro, setErro] = useState<Error | null>(null);

  const recarregar = useCallback(async () => {
    setErro(null);
    try {
      const { perfis: lista } = await chamarApi<{ perfis: PerfilPublico[] }>('/api/perfis');
      cache = lista;
      setPerfis(lista);
    } catch (e) {
      const codigo = (e as { code?: string })?.code;
      console.error('[PERFIS]', JSON.stringify({ codigo }));
      setErro(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  return { perfis, carregando, erro, recarregar };
}

/** Marca no cache que o perfil passou a ter PIN (depois de criar). */
export function marcarPinCriado(perfilId: string) {
  if (cache) cache = cache.map((p) => (p.id === perfilId ? { ...p, pinDefinido: true } : p));
}
