// Erros das finanças: mensagem amigável por tipo, um código pequeno para a
// pessoa ditar ao suporte (o Guilherme) e log sem dado pessoal.

export type TipoErroFin = 'sem-conexao' | 'permissao' | 'tempo' | 'conflito' | 'cota' | 'invalido' | 'desconhecido';

export interface ErroFin {
  tipo: TipoErroFin;
  codigo: string;
  mensagem: string;
  /** Vale tentar de novo? */
  podeTentarDeNovo: boolean;
  /** Código real do Firebase por trás do F0x (ex: 'failed-precondition'), quando houver. */
  firebaseCodigo?: string;
}

const POR_CODIGO: Record<string, Omit<ErroFin, 'codigo'> & { codigo: string }> = {
  unavailable: { tipo: 'sem-conexao', codigo: 'F01', mensagem: 'Sem conexão agora. Confira a internet e tente de novo.', podeTentarDeNovo: true },
  'permission-denied': { tipo: 'permissao', codigo: 'F02', mensagem: 'Sem permissão para salvar. Saia e entre de novo com o seu PIN.', podeTentarDeNovo: false },
  unauthenticated: { tipo: 'permissao', codigo: 'F03', mensagem: 'Sua sessão acabou. Entre de novo com o seu PIN.', podeTentarDeNovo: false },
  timeout: { tipo: 'tempo', codigo: 'F04', mensagem: 'Está demorando mais que o normal. Pode ser que ainda salve; confira o extrato em instantes.', podeTentarDeNovo: true },
  'deadline-exceeded': { tipo: 'tempo', codigo: 'F04', mensagem: 'Está demorando mais que o normal. Pode ser que ainda salve; confira o extrato em instantes.', podeTentarDeNovo: true },
  aborted: { tipo: 'conflito', codigo: 'F05', mensagem: 'Os dados mudaram enquanto você salvava. Tente de novo.', podeTentarDeNovo: true },
  'failed-precondition': { tipo: 'conflito', codigo: 'F06', mensagem: 'Não foi possível salvar agora. Tente de novo em instantes.', podeTentarDeNovo: true },
  'resource-exhausted': { tipo: 'cota', codigo: 'F07', mensagem: 'Muitas gravações em pouco tempo. Espere um minuto e tente de novo.', podeTentarDeNovo: true },
  'invalid-argument': { tipo: 'invalido', codigo: 'F08', mensagem: 'Algum dado não é válido. Confira os campos.', podeTentarDeNovo: false },
};

export function traduzirErro(e: unknown): ErroFin {
  const bruto = (e as { code?: unknown } | null)?.code;
  const codigo = typeof bruto === 'string' ? bruto.replace(/^firestore\//, '') : '';
  const achado = POR_CODIGO[codigo];
  if (achado) return { ...achado, firebaseCodigo: codigo || undefined };
  if (e instanceof Error && /Valor|parcela|data|categoria|conta/i.test(e.message) && !codigo) {
    return { tipo: 'invalido', codigo: 'F08', mensagem: e.message, podeTentarDeNovo: false, firebaseCodigo: codigo || undefined };
  }
  return {
    tipo: 'desconhecido',
    codigo: 'F99',
    mensagem: 'Algo deu errado ao salvar. Tente de novo.',
    podeTentarDeNovo: true,
    firebaseCodigo: codigo || undefined,
  };
}

/** Mensagem pronta para tela/toast: "mensagem (F06 · failed-precondition)". */
export function formatarErroFin(erro: ErroFin): string {
  const sufixo = erro.firebaseCodigo ? `${erro.codigo} · ${erro.firebaseCodigo}` : erro.codigo;
  return `${erro.mensagem} (${sufixo})`;
}

/** O que vai para o console: etapa e código, nunca valor, descrição ou nome. */
export function montarLogFin(etapa: string, e: unknown): string {
  const t = traduzirErro(e);
  const bruto = (e as { code?: unknown } | null)?.code;
  return `[FIN] ${JSON.stringify({ etapa, codigo: t.codigo, firebase: typeof bruto === 'string' ? bruto : undefined })}`;
}

export function logFin(etapa: string, e: unknown): void {
  console.warn(montarLogFin(etapa, e));
}
