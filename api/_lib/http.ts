// Utilitários HTTP das rotas /api: tipos mínimos, resposta padrão,
// timeout de 10 s e log estruturado de latência sem dado pessoal.
import { createHash } from 'node:crypto';
import { ErroConfiguracao } from './admin';

/** Só o que usamos da requisição da Vercel (evita depender de @vercel/node). */
export interface Requisicao {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface Resposta {
  status(codigo: number): Resposta;
  json(corpo: unknown): void;
  setHeader(nome: string, valor: string): void;
}

/** Erro com status HTTP e código curto, devolvido ao app como { erro, mensagem }. */
export class ErroApi extends Error {
  constructor(
    public status: number,
    public codigo: string,
    mensagem: string,
    public extra: Record<string, unknown> = {}
  ) {
    super(mensagem);
  }
}

export const PERFIS = ['guilherme', 'amanda', 'renata', 'vander', 'emanuella', 'lucas'] as const;
export type PerfilId = (typeof PERFIS)[number];

export function validarPerfil(valor: unknown): PerfilId {
  if (typeof valor !== 'string' || !(PERFIS as readonly string[]).includes(valor)) {
    throw new ErroApi(400, 'dados-invalidos', 'Perfil inválido.');
  }
  return valor as PerfilId;
}

/** Perfil de teste temporário (só para provar a assinatura do token).
 *  Formato fixo e sem relação com os 6 perfis reais; nunca aparece em /api/perfis. */
export const PADRAO_PERFIL_TESTE = /^teste-[a-z0-9]{12}$/;

export function validarPerfilOuTeste(valor: unknown): { id: string; teste: boolean } {
  if (typeof valor === 'string' && PADRAO_PERFIL_TESTE.test(valor)) return { id: valor, teste: true };
  return { id: validarPerfil(valor), teste: false };
}

export function validarPin(valor: unknown, campo = 'pin'): string {
  if (typeof valor !== 'string' || !/^\d{4}$/.test(valor)) {
    throw new ErroApi(400, 'dados-invalidos', `O campo ${campo} precisa ter 4 dígitos.`);
  }
  return valor;
}

export function lerCorpo(req: Requisicao): Record<string, unknown> {
  const corpo = typeof req.body === 'string' ? safeJson(req.body) : req.body;
  if (!corpo || typeof corpo !== 'object') throw new ErroApi(400, 'dados-invalidos', 'Corpo da requisição inválido.');
  return corpo as Record<string, unknown>;
}

function safeJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

/** Hash do IP: serve para contar tentativas sem guardar o IP de ninguém. */
export function chaveIp(req: Requisicao): string {
  const bruto = req.headers['x-forwarded-for'] ?? req.headers['x-real-ip'] ?? 'desconhecido';
  const ip = (Array.isArray(bruto) ? bruto[0] : bruto).split(',')[0].trim();
  return createHash('sha256').update('zagoapp-ip:' + ip).digest('hex').slice(0, 32);
}

const TEMPO_LIMITE_MS = 10000;

/** Corre a promessa contra 10 s (checklist 12). */
export function comTimeout<T>(promessa: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new ErroApi(504, 'timeout', 'O banco demorou para responder.')), TEMPO_LIMITE_MS);
    promessa.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

/**
 * Envolve uma rota: confere o método, mede o tempo, transforma qualquer erro
 * em resposta { erro, mensagem } e loga só rota, status, código e duração.
 */
export function rota(nome: string, metodo: 'GET' | 'POST', executar: (req: Requisicao) => Promise<unknown>) {
  return async (req: Requisicao, res: Resposta): Promise<void> => {
    const inicio = Date.now();
    let status = 200;
    let codigo = 'ok';
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (req.method !== metodo) throw new ErroApi(405, 'metodo-invalido', `Use ${metodo}.`);
      const corpo = await executar(req);
      res.status(200).json(corpo);
    } catch (erro) {
      if (erro instanceof ErroApi) {
        status = erro.status;
        codigo = erro.codigo;
        res.status(status).json({ erro: codigo, mensagem: erro.message, ...erro.extra });
      } else if (erro instanceof ErroConfiguracao) {
        status = 500;
        codigo = erro.codigo;
        res.status(status).json({ erro: codigo, mensagem: 'Servidor sem configuração. Avise o Zago.' });
      } else {
        status = 500;
        codigo = 'erro-interno';
        // Só o tipo do erro e a mensagem técnica; nunca corpo da requisição (tem PIN).
        console.error('[API]', JSON.stringify({ rota: nome, tipo: (erro as Error)?.name, mensagem: (erro as Error)?.message }));
        res.status(status).json({ erro: codigo, mensagem: 'Erro inesperado no servidor.' });
      }
    } finally {
      console.log('[API]', JSON.stringify({ rota: nome, status, codigo, ms: Date.now() - inicio }));
    }
  };
}
