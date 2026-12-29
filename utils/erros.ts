// Tratamento de erro único do app.
//
// Antes cada tela fazia `await algo()` sem try/catch (o erro sumia e o botão
// parecia não fazer nada) ou um `console.error` com o objeto inteiro (que pode
// levar caminho de documento e nome de pessoa para o log). Agora toda ação
// passa por aqui:
//   1. classifica o erro por tipo (permissão, conexão, outro);
//   2. devolve uma mensagem amigável em pt-BR + o código técnico curto;
//   3. loga só o prefixo, a etapa e o código, nunca dado pessoal, PIN ou token.
import { showAlert } from '@/utils/alert';

export type TipoErro = 'permissao' | 'conexao' | 'demorou' | 'outro';

export interface ErroAmigavel {
  tipo: TipoErro;
  /** Código técnico curto (ex: permission-denied), mostrado em letra pequena. */
  codigo: string;
  /** Texto para a família. */
  mensagem: string;
}

const PERMISSAO = new Set(['permission-denied', 'unauthenticated', 'servidor-sem-chave']);
const CONEXAO = new Set([
  'unavailable',
  'sem-conexao',
  'auth/network-request-failed',
  'failed-precondition',
]);
// Tempo esgotado é diferente de "sem conexão": no Firestore a gravação pode
// ter ficado na fila e ainda chegar ao servidor quando a rede voltar.
const DEMOROU = new Set(['timeout', 'deadline-exceeded']);

/** 'salvar' para gravações, 'carregar' para leituras (muda só o "demorou"). */
export type ContextoErro = 'salvar' | 'carregar';

const MENSAGENS: Record<TipoErro, string> = {
  permissao: 'Sem permissão para fazer isso. Saia e entre de novo no seu perfil; se continuar, avise o Zago.',
  conexao: 'Sem conexão com o servidor. Confira a internet e tente de novo.',
  demorou: 'A conexão está lenta e não deu para confirmar. Confira se a mudança apareceu antes de tentar de novo.',
  outro: 'Algo deu errado. Tente de novo.',
};

const DEMOROU_AO_CARREGAR = 'O servidor demorou para responder. Confira a internet e tente de novo.';

/** Lê o código de qualquer erro (Firebase, API, withTimeout) sem quebrar. */
export function codigoDoErro(erro: unknown): string {
  const bruto = (erro as { code?: unknown } | null)?.code;
  if (typeof bruto !== 'string' || !bruto) return 'desconhecido';
  return bruto.replace(/^firestore\//, '');
}

export function classificarErro(erro: unknown, contexto: ContextoErro = 'salvar'): ErroAmigavel {
  const codigo = codigoDoErro(erro);
  let tipo: TipoErro = 'outro';
  if (PERMISSAO.has(codigo)) tipo = 'permissao';
  else if (DEMOROU.has(codigo)) tipo = 'demorou';
  else if (CONEXAO.has(codigo)) tipo = 'conexao';
  const mensagem = tipo === 'demorou' && contexto === 'carregar' ? DEMOROU_AO_CARREGAR : MENSAGENS[tipo];
  return { tipo, codigo, mensagem };
}

/**
 * Registra o erro no console com prefixo (ex: '[AFAZERES]') e devolve a versão
 * amigável. O log leva só etapa, tipo e código: nada de título de tarefa,
 * nome de pessoa, id de documento, PIN ou token.
 */
export function registrarErro(
  prefixo: string,
  etapa: string,
  erro: unknown,
  contexto: ContextoErro = 'salvar'
): ErroAmigavel {
  const amigavel = classificarErro(erro, contexto);
  console.error(prefixo, JSON.stringify({ etapa, tipo: amigavel.tipo, codigo: amigavel.codigo }));
  return amigavel;
}

/** Registra e mostra um aviso na tela (título + mensagem + código técnico). */
export function avisarErro(prefixo: string, etapa: string, erro: unknown, titulo = 'Não foi possível salvar'): ErroAmigavel {
  const amigavel = registrarErro(prefixo, etapa, erro);
  showAlert(titulo, `${amigavel.mensagem}\n\ncódigo: ${amigavel.codigo}`);
  return amigavel;
}
