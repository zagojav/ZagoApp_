// Montagem de lançamentos (simples, parcelados, recorrentes) e validações
// da tela de lançar. Tudo puro: o id vem de fora para os testes serem estáveis.
import { adicionarMeses, dataMuitoDistante, dataValida, mesDe, montar, partes, diasNoMes, type DataISO, type MesISO } from './datas';
import { dividirParcelas, MAX_CENTAVOS } from './dinheiro';
import { faturaDaCompra } from './fatura';
import type { Aporte, Conta, Recorrencia, TipoTransacao, Transacao } from './tipos';

export interface EntradaLancamento {
  tipo: TipoTransacao;
  valorCentavos: number;
  data: DataISO;
  descricao: string;
  categoriaId: string | null;
  contaId: string | null;
  contaDestinoId?: string | null;
  /** Se omitido, usa a regra padrão (`pagoPadrao`). */
  pago?: boolean;
  parcelas?: number;
  recorrenciaId?: string | null;
}

/** Pago por padrão: lançamento de hoje ou do passado, ou qualquer compra no cartão. */
export function pagoPadrao(data: DataISO, hoje: DataISO, conta: Pick<Conta, 'tipo'> | null | undefined): boolean {
  if (conta?.tipo === 'cartao') return true;
  return data <= hoje;
}

export type ProblemaLancamento =
  | 'valor-zero'
  | 'valor-grande'
  | 'data-invalida'
  | 'sem-categoria'
  | 'sem-conta'
  | 'contas-iguais'
  | 'parcelas-invalidas';

/** Primeira coisa errada no que a pessoa preencheu, ou null se está tudo certo. */
export function validarLancamento(e: EntradaLancamento): ProblemaLancamento | null {
  if (!Number.isInteger(e.valorCentavos) || e.valorCentavos <= 0) return 'valor-zero';
  if (e.valorCentavos > MAX_CENTAVOS) return 'valor-grande';
  if (!dataValida(e.data)) return 'data-invalida';
  if (e.tipo !== 'transferencia' && !e.categoriaId) return 'sem-categoria';
  if (e.tipo === 'transferencia') {
    if (!e.contaId || !e.contaDestinoId) return 'sem-conta';
    if (e.contaId === e.contaDestinoId) return 'contas-iguais';
  }
  if (e.parcelas !== undefined && (!Number.isInteger(e.parcelas) || e.parcelas < 1 || e.parcelas > 24)) return 'parcelas-invalidas';
  return null;
}

export const MENSAGEM_PROBLEMA: Record<ProblemaLancamento, string> = {
  'valor-zero': 'Digite um valor maior que zero.',
  'valor-grande': 'Esse valor é grande demais.',
  'data-invalida': 'A data não é válida.',
  'sem-categoria': 'Escolha uma categoria.',
  'sem-conta': 'Escolha as duas contas.',
  'contas-iguais': 'Escolha contas diferentes.',
  'parcelas-invalidas': 'Parcelas de 2 a 24.',
};

interface OpcoesMontagem {
  hoje: DataISO;
  conta: Conta | null | undefined;
  /** Gera um id novo para cada lançamento. */
  novoId: () => string;
  agora: number;
}

/** Cria o lançamento (ou os N lançamentos de uma compra parcelada). */
export function montarLancamentos(e: EntradaLancamento, op: OpcoesMontagem): Transacao[] {
  const problema = validarLancamento(e);
  if (problema) throw new Error(MENSAGEM_PROBLEMA[problema]);
  const n = e.parcelas && e.parcelas > 1 && e.tipo === 'despesa' ? e.parcelas : 1;
  const valores = dividirParcelas(e.valorCentavos, n);
  const grupo = n > 1 ? op.novoId() : null;
  const cartao = op.conta && op.conta.tipo === 'cartao' && op.conta.diaFechamento && op.conta.diaVencimento ? op.conta : null;

  return valores.map((valor, i) => {
    // Sempre a partir da data original: 31/01 -> 28/02 -> 31/03 (sem "escorregar").
    const data = adicionarMeses(e.data, i);
    const pago = e.pago ?? pagoPadrao(data, op.hoje, op.conta);
    return {
      id: op.novoId(),
      tipo: e.tipo,
      valorCentavos: valor,
      data,
      descricao: e.descricao.trim().slice(0, 120),
      categoriaId: e.tipo === 'transferencia' ? null : e.categoriaId,
      contaId: e.contaId,
      contaDestinoId: e.tipo === 'transferencia' ? e.contaDestinoId ?? null : null,
      pago,
      pagoEm: pago ? data : null,
      parcelaGrupoId: grupo,
      parcelaNumero: grupo ? i + 1 : null,
      parcelaTotal: grupo ? n : null,
      recorrenciaId: e.recorrenciaId ?? null,
      mesFatura: cartao && e.tipo === 'despesa' ? faturaDaCompra(data, cartao.diaFechamento!, cartao.diaVencimento!).mesFatura : null,
      criadoEm: op.agora,
    };
  });
}

/** Mesmo valor + categoria + dia + tipo de algo que já existe: provável toque duplo ou repetição. */
export function acharDuplicada(nova: Pick<Transacao, 'valorCentavos' | 'categoriaId' | 'data' | 'tipo'>, existentes: Transacao[]): Transacao | null {
  return (
    existentes.find(
      (t) =>
        t.valorCentavos === nova.valorCentavos &&
        t.categoriaId === nova.categoriaId &&
        t.data === nova.data &&
        t.tipo === nova.tipo
    ) ?? null
  );
}

export function perguntarSeDataDistante(data: DataISO, hoje: DataISO): boolean {
  return dataMuitoDistante(data, hoje);
}

/** Que lançamentos do grupo uma edição/exclusão atinge. */
export type EscopoParcela = 'esta' | 'proximas' | 'todas';

export function escolherDoGrupo(grupo: Transacao[], alvo: Transacao, escopo: EscopoParcela): Transacao[] {
  if (!alvo.parcelaGrupoId || escopo === 'esta') return grupo.filter((t) => t.id === alvo.id).length ? grupo.filter((t) => t.id === alvo.id) : [alvo];
  const ordenado = [...grupo].sort((a, b) => (a.parcelaNumero ?? 0) - (b.parcelaNumero ?? 0));
  if (escopo === 'todas') return ordenado;
  return ordenado.filter((t) => (t.parcelaNumero ?? 0) >= (alvo.parcelaNumero ?? 0));
}

// ---- Recorrências ---------------------------------------------------------

/** Data do lançamento de uma recorrência em certo mês (dia 31 em mês curto cai no último dia). */
export function dataDaRecorrencia(rec: Pick<Recorrencia, 'dia'>, mes: MesISO): DataISO {
  const [a, m] = partes(`${mes}-01`);
  return montar(a, m, Math.min(rec.dia, diasNoMes(mes)));
}

/**
 * Meses que ainda precisam ser gerados: do mês seguinte ao último gerado (ou
 * do início) até o mês atual. No máximo 12, para um app parado por muito
 * tempo não despejar anos de lançamentos de uma vez.
 */
export function mesesPendentesDaRecorrencia(rec: Recorrencia, hoje: DataISO): MesISO[] {
  if (!rec.ativa) return [];
  const atual = mesDe(hoje);
  const lista: MesISO[] = [];
  let mes = rec.ultimoMes ? proximo(rec.ultimoMes) : rec.inicioMes;
  while (mes <= atual && lista.length < 12) {
    lista.push(mes);
    mes = proximo(mes);
  }
  return lista;
}

function proximo(mes: MesISO): MesISO {
  const a = parseInt(mes.slice(0, 4), 10);
  const m = parseInt(mes.slice(5, 7), 10);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
}

/** Lançamento gerado por uma recorrência. O id é fixo por (recorrência, mês): gerar duas vezes não duplica. */
export function lancamentoDaRecorrencia(rec: Recorrencia, mes: MesISO, hoje: DataISO, conta: Conta | null | undefined, agora: number): Transacao {
  const data = dataDaRecorrencia(rec, mes);
  const pago = pagoPadrao(data, hoje, conta);
  return {
    id: `rec_${rec.id}_${mes}`,
    tipo: rec.tipo,
    valorCentavos: rec.valorCentavos,
    data,
    descricao: rec.descricao,
    categoriaId: rec.categoriaId,
    contaId: rec.contaId,
    contaDestinoId: null,
    pago,
    pagoEm: pago ? data : null,
    parcelaGrupoId: null,
    parcelaNumero: null,
    parcelaTotal: null,
    recorrenciaId: rec.id,
    mesFatura:
      conta && conta.tipo === 'cartao' && conta.diaFechamento && conta.diaVencimento && rec.tipo === 'despesa'
        ? faturaDaCompra(data, conta.diaFechamento, conta.diaVencimento).mesFatura
        : null,
    criadoEm: agora,
  };
}

export interface EntradaAporte {
  metaNome: string;
  valorCentavos: number;
  /** Null = aporte sem lançamento (compatibilidade com metas que não pedem conta). */
  contaId: string | null;
  data: DataISO;
  /** Semana do desafio de 52 semanas, quando for o caso. */
  semana?: number;
}

/**
 * Aportar numa meta é dinheiro saindo de uma conta: monta a despesa (já paga,
 * sem categoria) que representa isso e o registro de aporte, com o mesmo id
 * — assim o aporte sabe qual lançamento desfazer se for removido.
 */
export function lancamentoDoAporte(e: EntradaAporte, op: { novoId: () => string; agora: number }): { transacao: Transacao; aporte: Aporte } {
  const id = op.novoId();
  const transacao: Transacao = {
    id,
    tipo: 'despesa',
    valorCentavos: e.valorCentavos,
    data: e.data,
    descricao: `Guardado para ${e.metaNome}`.slice(0, 80),
    categoriaId: null,
    contaId: e.contaId,
    contaDestinoId: null,
    pago: true,
    pagoEm: e.data,
    parcelaGrupoId: null,
    parcelaNumero: null,
    parcelaTotal: null,
    recorrenciaId: null,
    mesFatura: null,
    criadoEm: op.agora,
  };
  const aporte: Aporte = { id, data: e.data, valorCentavos: e.valorCentavos, ...(e.semana ? { semana: e.semana } : {}), ...(e.contaId ? { contaId: e.contaId } : {}) };
  return { transacao, aporte };
}

