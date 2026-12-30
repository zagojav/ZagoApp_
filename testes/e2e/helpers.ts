// Ajudantes comuns aos specs de Fase 1.
import type { Page } from '@playwright/test';

/**
 * Único ruído esperado do harness local: o Speed Insights da Vercel
 * (components/vercel-speed-insights.tsx) pede /_vercel/speed-insights/
 * script.js, que só existe de verdade na Vercel — aqui (testes/e2e/
 * servidor.ts) devolve 404 de propósito. Fora isso, qualquer erro de
 * console é bug de verdade.
 */
const RUIDO_CONHECIDO = /Failed to load resource: the server responded with a status of 404/;

/** Registra erros de console/página na `page`; devolve o array (some sozinho ao fim do teste). */
export function capturarErrosDeConsole(page: Page): string[] {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error' && !RUIDO_CONHECIDO.test(m.text())) erros.push(m.text());
  });
  return erros;
}
