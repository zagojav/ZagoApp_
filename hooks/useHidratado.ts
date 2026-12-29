import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Na web o site é gerado em HTML estático no build (static rendering do
 * expo-router). O primeiro render no navegador precisa sair IGUAL a esse HTML,
 * senão o React acusa o erro #418 (hydration mismatch) e redesenha tudo.
 *
 * O que não existe no build não pode entrar no primeiro render: parâmetros
 * da URL (?userId=...), a data de hoje, o tamanho da tela. Telas que dependem
 * disso esperam este hook virar `true` (logo depois do primeiro render).
 *
 * No celular não há HTML estático, então já começa `true`.
 */
export function useHidratado(): boolean {
  const [hidratado, setHidratado] = useState(Platform.OS !== 'web');
  useEffect(() => {
    setHidratado(true);
  }, []);
  return hidratado;
}
