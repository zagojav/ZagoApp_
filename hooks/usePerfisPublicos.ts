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
    // "Tentar de novo" precisa mostrar o carregando; sem isso a tela ficava
    // vazia (nem erro, nem perfis) até a resposta chegar.
    if (cache === null) setCarregando(true);
    try {
      const resposta = await chamarApi<{ perfis?: unknown }>('/api/perfis');
      // Se a rota devolver outra coisa (ex: o index.html do site quando a
      // /api não está publicada), `perfis` vinha undefined e a tela quebrava
      // com "Cannot read properties of undefined (reading 'find')".
      if (!Array.isArray(resposta?.perfis)) {
        throw Object.assign(new Error('Resposta inesperada do servidor.'), { code: 'resposta-invalida' });
      }
      const lista = resposta.perfis as PerfilPublico[];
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
