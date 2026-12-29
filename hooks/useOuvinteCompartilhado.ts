import { useEffect, useState } from 'react';
import type { EstadoOuvinte, OuvinteCompartilhado } from '@/utils/ouvinteCompartilhado';

/** Lê um ouvinte compartilhado e acompanha as mudanças enquanto montado. */
export function useOuvinteCompartilhado<T>(ouvinte: OuvinteCompartilhado<T>): EstadoOuvinte<T> {
  const [estado, setEstado] = useState(ouvinte.atual);
  useEffect(() => ouvinte.inscrever(setEstado), [ouvinte]);
  return estado;
}
