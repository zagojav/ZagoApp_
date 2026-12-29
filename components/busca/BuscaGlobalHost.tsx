import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { BuscaGlobal } from '@/components/busca/BuscaGlobal';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { aoPedirBusca } from '@/utils/buscaGlobal';

/**
 * Fica no layout do menu: escuta o atalho Ctrl+K (Cmd+K no Mac) na web e o
 * pedido de abrir vindo da lupa. Os dados da busca só são carregados enquanto
 * ela está aberta.
 */
export function BuscaGlobalHost() {
  const { activeProfileId } = useActiveProfile();
  const [aberta, setAberta] = useState(false);

  useEffect(() => aoPedirBusca(() => setAberta(true)), []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const aoTeclar = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAberta(true);
      }
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, []);

  if (!aberta || !activeProfileId) return null;
  return <BuscaGlobal personId={activeProfileId} aoFechar={() => setAberta(false)} />;
}
