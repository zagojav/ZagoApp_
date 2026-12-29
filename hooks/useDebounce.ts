import { useEffect, useState } from 'react';

/** Devolve `valor` só depois de `esperaMs` sem mudar (usado nas buscas, 300 ms). */
export function useDebounce<T>(valor: T, esperaMs = 300): T {
  const [atrasado, setAtrasado] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setAtrasado(valor), esperaMs);
    return () => clearTimeout(t);
  }, [valor, esperaMs]);
  return atrasado;
}
