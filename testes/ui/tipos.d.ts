// O teste de fumaça renderiza no servidor; o projeto não usa @types/react-dom.
declare module 'react-dom/server' {
  export function renderToString(elemento: unknown): string;
}
