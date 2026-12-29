// Mensagem amigável por tipo de erro + código técnico curto + log sem dado pessoal.

export type TipoErroCompras = 'sem-permissao' | 'sem-conexao' | 'tempo-esgotado' | 'limite' | 'arquivo' | 'desconhecido';

export interface ErroAmigavel {
  tipo: TipoErroCompras;
  mensagem: string;
  /** Código técnico pequeno para o suporte, ex: "permission-denied". */
  codigo: string;
}

/** Texto final exibido: mensagem + código entre parênteses. */
export function textoDoErro(e: ErroAmigavel): string {
  return `${e.mensagem} (${e.codigo})`;
}

export function traduzirErro(erro: unknown): ErroAmigavel {
  const bruto = (erro as { code?: unknown })?.code;
  const codigo = typeof bruto === 'string' ? bruto.replace(/^firestore\//, '').slice(0, 40) : 'erro';
  switch (codigo) {
    case 'permission-denied':
    case 'unauthenticated':
      return { tipo: 'sem-permissao', codigo, mensagem: 'Você não tem permissão para isso agora. Saia e entre de novo com seu PIN.' };
    case 'unavailable':
    case 'network-request-failed':
      return { tipo: 'sem-conexao', codigo, mensagem: 'Sem conexão com o servidor. Confira a internet e tente de novo.' };
    case 'timeout':
    case 'deadline-exceeded':
      return { tipo: 'tempo-esgotado', codigo, mensagem: 'Demorou demais e foi cancelado. Tente de novo.' };
    case 'resource-exhausted':
      return { tipo: 'limite', codigo, mensagem: 'O limite de uso do servidor foi atingido. Tente de novo mais tarde.' };
    case 'arquivo':
      return { tipo: 'arquivo', codigo, mensagem: 'Não consegui abrir esse arquivo.' };
    default:
      return { tipo: 'desconhecido', codigo, mensagem: 'Algo deu errado. Tente de novo.' };
  }
}

/** Log com prefixo fixo e só o contexto e o código: nunca nomes de itens, pessoas ou textos do usuário. */
export function logCompras(contexto: string, erro: unknown): ErroAmigavel {
  const amigavel = traduzirErro(erro);
  console.error(`[COMPRAS] ${contexto}: ${amigavel.codigo}`);
  return amigavel;
}
