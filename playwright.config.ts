// Fase 1 da missão de QA: app web contra os emuladores (Auth + Firestore),
// com dados semeados (6 perfis, PIN 1234). Veja testes/e2e/README.md.
import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
import { gerarCredencialBase64 } from './testes/e2e/credencial-teste';

const PORTA = 4600;
const BASE_URL = `http://127.0.0.1:${PORTA}`;

// Gerada uma vez por execução; o mesmo processo roda o config, o globalSetup
// (semear) e, por herança de process.env, o servidor /api — todos enxergam a
// mesma credencial falsa.
process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 ??= gerarCredencialBase64();
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';

export default defineConfig({
  testDir: './testes/e2e/specs',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'testes/e2e/relatorio' }]],
  globalSetup: path.resolve(__dirname, 'testes/e2e/global-setup.ts'),
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npx tsx testes/e2e/servidor.ts',
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      PORTA_E2E: String(PORTA),
      DIST_DIR_E2E: process.env.DIST_DIR_E2E ?? 'dist-e2e',
      FIREBASE_SERVICE_ACCOUNT_BASE64: process.env.FIREBASE_SERVICE_ACCOUNT_BASE64,
      FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST,
      FIREBASE_AUTH_EMULATOR_HOST: process.env.FIREBASE_AUTH_EMULATOR_HOST,
    },
  },
  projects: [
    { name: 'chromium-largo', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'chromium-android', use: { ...devices['Pixel 7'] } },
    { name: 'webkit-largo', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } } },
    { name: 'webkit-iphone', use: { ...devices['iPhone 14'] } },
  ],
});
