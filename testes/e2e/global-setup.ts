// Sobe os emuladores (Firestore + Auth) uma vez para toda a rodada de
// testes, semeia os 6 perfis e devolve a função que desliga tudo no fim.
// O servidor estático + /api (testes/e2e/servidor.ts) é responsabilidade do
// `webServer` do playwright.config.ts, não daqui.
import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import { PROJETO_E2E } from './projeto';
import { semear } from './seed';

function portaAberta(porta: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port: porta, host: '127.0.0.1' });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

async function esperarPortas(portas: number[], tempoLimiteMs: number): Promise<void> {
  const fim = Date.now() + tempoLimiteMs;
  while (Date.now() < fim) {
    const abertas = await Promise.all(portas.map(portaAberta));
    if (abertas.every(Boolean)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Emulador não respondeu nas portas ${portas.join(', ')} em ${tempoLimiteMs}ms`);
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  const processo: ChildProcess = spawn(
    'npx',
    ['--yes', 'firebase-tools@14', 'emulators:start', '--only', 'auth,firestore', '--project', PROJETO_E2E],
    { stdio: 'inherit', env: process.env }
  );

  await esperarPortas([8080, 9099], 60_000);
  // As portas TCP já respondem um pouco antes da API REST aceitar escritas; uma folga curta evita corrida.
  await new Promise((r) => setTimeout(r, 1500));
  await semear();

  return async () => {
    processo.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 500));
  };
}
