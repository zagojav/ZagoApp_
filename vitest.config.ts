import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Dois grupos de teste:
//  unit   -> lógica pura (dinheiro, datas, CSV, alertas...), roda em qualquer lugar.
//  regras -> regras do Firestore; precisa do emulador (npm run test:regras).
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname) } },
  test: {
    projects: [
      {
        extends: true,
        test: { name: 'unit', include: ['**/*.test.ts'], exclude: ['node_modules/**', 'testes/regras/**', 'dist/**', '.claude/**'] },
      },
      {
        extends: true,
        test: { name: 'regras', include: ['testes/regras/**/*.test.ts'],
        exclude: ['.claude/**', 'node_modules/**'], testTimeout: 20000, sequence: { concurrent: false } },
      },
    ],
  },
});
