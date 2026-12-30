// Servidor único pros testes E2E: serve o export estático (dist/) e, na
// mesma porta, as rotas /api/* (os mesmos handlers da Vercel, sem usar
// `vercel dev`). Assim o app fala com /api por origem própria, como em
// produção, sem CORS. Aponta para o emulador do Firestore/Auth (ver
// servicos/firebase.ts, EXPO_PUBLIC_USE_FIREBASE_EMULADOR=1).
import { createReadStream, existsSync, statSync } from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.isAbsolute(process.env.DIST_DIR_E2E ?? '')
  ? (process.env.DIST_DIR_E2E as string)
  : path.join(RAIZ, process.env.DIST_DIR_E2E ?? 'dist');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

interface Requisicao {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface Resposta {
  status(codigo: number): Resposta;
  json(corpo: unknown): void;
  setHeader(nome: string, valor: string): void;
}
type Handler = (req: Requisicao, res: Resposta) => Promise<void>;

async function carregarRotas(): Promise<Record<string, Handler>> {
  const [perfis, entrar, criarPin, alterarPin] = await Promise.all([
    import('../../api/perfis'),
    import('../../api/entrar'),
    import('../../api/criar-pin'),
    import('../../api/alterar-pin'),
  ]);
  return {
    '/api/perfis': perfis.default,
    '/api/entrar': entrar.default,
    '/api/criar-pin': criarPin.default,
    '/api/alterar-pin': alterarPin.default,
  };
}

function lerCorpo(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    req.on('data', (c) => partes.push(c as Buffer));
    req.on('end', () => resolve(Buffer.concat(partes).toString('utf8')));
    req.on('error', reject);
  });
}

function servirEstatico(caminho: string, res: ServerResponse): void {
  const semQuery = caminho.split('?')[0];
  // /_vercel/... só existe de verdade na Vercel (ex.: o script do Speed
  // Insights); aqui cai em 404 em vez do SPA fallback, senão o navegador
  // tenta executar o HTML do index como JS ("Unexpected token '<'").
  if (semQuery.startsWith('/_vercel/')) {
    res.statusCode = 404;
    res.end();
    return;
  }
  const candidatos = semQuery === '/' ? ['/index.html'] : [semQuery, `${semQuery}.html`];
  for (const c of candidatos) {
    const arquivo = path.join(DIST, decodeURIComponent(c));
    if (existsSync(arquivo) && statSync(arquivo).isFile()) {
      const ext = path.extname(arquivo);
      res.setHeader('Content-Type', MIME[ext] ?? 'application/octet-stream');
      createReadStream(arquivo).pipe(res);
      return;
    }
  }
  // Um caminho com extensão (ex.: .js, .png) que não bateu com nenhum
  // arquivo é mesmo um 404 — só rotas "limpas" (sem extensão) caem no SPA
  // fallback, igual ao rewrite da Vercel em vercel.json.
  if (path.extname(semQuery)) {
    res.statusCode = 404;
    res.end();
    return;
  }
  const indice = path.join(DIST, 'index.html');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  createReadStream(indice).pipe(res);
}

async function main() {
  const porta = Number(process.env.PORTA_E2E ?? 4600);
  const rotas = await carregarRotas();

  const server = http.createServer(async (req, res) => {
    const caminho = req.url ?? '/';
    const base = caminho.split('?')[0];
    const handler = rotas[base];
    if (!handler) {
      servirEstatico(caminho, res);
      return;
    }
    const corpo = await lerCorpo(req);
    const reqAdaptado: Requisicao = { method: req.method, headers: req.headers as Requisicao['headers'], body: corpo };
    const respostaAdaptada: Resposta = {
      status(codigo) {
        res.statusCode = codigo;
        return respostaAdaptada;
      },
      json(c) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify(c));
      },
      setHeader(n, v) {
        res.setHeader(n, v);
      },
    };
    try {
      await handler(reqAdaptado, respostaAdaptada);
    } catch (e) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ erro: 'erro-interno', mensagem: e instanceof Error ? e.message : String(e) }));
    }
  });

  server.listen(porta, () => console.log(`[e2e] servidor em http://127.0.0.1:${porta}`));
}

main();
