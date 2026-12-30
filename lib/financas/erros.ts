// Erros das finanças: mensagem amigável por tipo, um código pequeno para a
// pessoa ditar ao suporte (o Guilherme) e log sem dado pessoal.

export type TipoErroFin = 'sem-conexao' | 'permissao' | 'tempo' | 'conflito' | 'cota' | 'invalido' | 'desconhecido';

/** Uma consulta (onSnapshot, getDocs) é "leitura"; lançar, editar e excluir são "escrita". */
export type OperacaoFin = 'leitura' | 'escrita';

export interface ErroFin {
  tipo: TipoErroFin;
  codigo: string;
  mensagem: string;
  /** Vale tentar de novo? */
  podeTentarDeNovo: boolean;
  /** Código real do Firebase por trás do F0x (ex: 'failed-precondition'), quando houver. */
  firebaseCodigo?: string;
}

const POR_CODIGO: Record<string, { tipo: TipoErroFin; codigo: string; podeTentarDeNovo: boolean; mensagem: (op: OperacaoFin) => string }> = {
  unavailable: { tipo: 'sem-conexao', codigo: 'F01', podeTentarDeNovo: true, mensagem: () => 'Sem conexão agora. Confira a internet e tente de novo.' },
  'permission-denied': {
    tipo: 'permissao',
    codigo: 'F02',
    podeTentarDeNovo: false,
    mensagem: (op) => `Sem permissão para ${op === 'leitura' ? 'carregar' : 'salvar'} agora. Saia e entre de novo com o seu PIN.`,
  },
  unauthenticated: { tipo: 'permissao', codigo: 'F03', podeTentarDeNovo: false, mensagem: () => 'Sua sessão acabou. Entre de novo com o seu PIN.' },
  timeout: {
    tipo: 'tempo',
    codigo: 'F04',
    podeTentarDeNovo: true,
    mensagem: (op) =>
      op === 'leitura'
        ? 'Está demorando mais que o normal para carregar. Tente de novo em instantes.'
        : 'Está demorando mais que o normal. Pode ser que ainda salve; confira o extrato em instantes.',
  },
  'deadline-exceeded': {
    tipo: 'tempo',
    codigo: 'F04',
    podeTentarDeNovo: true,
    mensagem: (op) =>
      op === 'leitura'
        ? 'Está demorando mais que o normal para carregar. Tente de novo em instantes.'
        : 'Está demorando mais que o normal. Pode ser que ainda salve; confira o extrato em instantes.',
  },
  aborted: {
    tipo: 'conflito',
    codigo: 'F05',
    podeTentarDeNovo: true,
    mensagem: (op) => (op === 'leitura' ? 'Os dados mudaram enquanto carregavam. Tente de novo.' : 'Os dados mudaram enquanto você salvava. Tente de novo.'),
  },
  'failed-precondition': {
    tipo: 'conflito',
    codigo: 'F06',
    podeTentarDeNovo: true,
    mensagem: (op) => `Não foi possível ${op === 'leitura' ? 'carregar' : 'salvar'} agora. Tente de novo em instantes.`,
  },
  'resource-exhausted': {
    tipo: 'cota',
    codigo: 'F07',
    podeTentarDeNovo: true,
    mensagem: (op) => `Muitas ${op === 'leitura' ? 'leituras' : 'gravações'} em pouco tempo. Espere um minuto e tente de novo.`,
  },
  'invalid-argument': { tipo: 'invalido', codigo: 'F08', podeTentarDeNovo: false, mensagem: () => 'Algum dado não é válido. Confira os campos.' },
};

export function traduzirErro(e: unknown, operacao: OperacaoFin = 'escrita'): ErroFin {
  const bruto = (e as { code?: unknown } | null)?.code;
  const codigo = typeof bruto === 'string' ? bruto.replace(/^firestore\//, '') : '';
  const achado = POR_CODIGO[codigo];
  if (achado) return { tipo: achado.tipo, codigo: achado.codigo, podeTentarDeNovo: achado.podeTentarDeNovo, mensagem: achado.mensagem(operacao), firebaseCodigo: codigo || undefined };
  if (e instanceof Error && /Valor|parcela|data|categoria|conta/i.test(e.message) && !codigo) {
    return { tipo: 'invalido', codigo: 'F08', mensagem: e.message, podeTentarDeNovo: false, firebaseCodigo: codigo || undefined };
  }
  return {
    tipo: 'desconhecido',
    codigo: 'F99',
    mensagem: `Algo deu errado ao ${operacao === 'leitura' ? 'carregar' : 'salvar'}. Tente de novo.`,
    podeTentarDeNovo: true,
    firebaseCodigo: codigo || undefined,
  };
}

/** Mensagem pronta para tela/toast: "mensagem (F06 · failed-precondition)". */
export function formatarErroFin(erro: ErroFin): string {
  const sufixo = erro.firebaseCodigo ? `${erro.codigo} · ${erro.firebaseCodigo}` : erro.codigo;
  return `${erro.mensagem} (${sufixo})`;
}

/**
 * O que vai para o console: etapa e código, nunca valor, descrição ou nome.
 * Em failed-precondition a mensagem do Firestore só fala da consulta (ex.:
 * o link para criar o índice que falta) — por isso é a única em que vale
 * mandar a mensagem original pro console (nunca pra tela).
 */
export function montarLogFin(etapa: string, e: unknown): string {
  const t = traduzirErro(e);
  const bruto = (e as { code?: unknown } | null)?.code;
  const detalhe = t.codigo === 'F06' && e instanceof Error ? e.message.slice(0, 300) : undefined;
  return `[FIN] ${JSON.stringify({ etapa, codigo: t.codigo, firebase: typeof bruto === 'string' ? bruto : undefined, detalhe })}`;
}

export function logFin(etapa: string, e: unknown): void {
  console.warn(montarLogFin(etapa, e));
}
