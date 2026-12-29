import { useEffect } from 'react';
import { router, useSegments } from 'expo-router';
import { useSessao } from '@/context/SessaoContext';

// Rotas que funcionam sem login: a tela inicial (decide para onde ir), as
// telas de perfil e PIN, e a página 404.
const PUBLICAS = new Set(['(auth)', '+not-found', '_sitemap']);

/**
 * Sem sessão do perfil, qualquer tela interna (Listas, Pets, pessoal,
 * calendário...) volta para o início, que leva à seleção de perfil. Evita
 * abrir uma tela por link direto e ver erro de permissão em todo lugar.
 */
export function GuardaDeSessao() {
  const { perfilDaSessao, carregando } = useSessao();
  const segmentos = useSegments();
  const primeiro = segmentos[0] as string | undefined;
  const privada = primeiro !== undefined && !PUBLICAS.has(primeiro);

  useEffect(() => {
    if (!carregando && !perfilDaSessao && privada) {
      router.replace('/');
    }
  }, [carregando, perfilDaSessao, privada]);

  return null;
}
