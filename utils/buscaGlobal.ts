// Ponte simples para abrir a busca global de qualquer lugar (lupa da Home,
// atalho Ctrl+K) sem passar propriedade por várias telas.
const ouvintes = new Set<() => void>();

export function abrirBusca(): void {
  ouvintes.forEach((f) => f());
}

/** Registra quem abre a busca; devolve a função que cancela. */
export function aoPedirBusca(f: () => void): () => void {
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
}
