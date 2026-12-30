// Tipos de dados das finanças. Tudo em centavos inteiros e datas "AAAA-MM-DD".
import type { DataISO, MesISO } from './datas';

export type TipoTransacao = 'despesa' | 'receita' | 'transferencia';

export interface Transacao {
  id: string;
  tipo: TipoTransacao;
  /** Sempre positivo; o sinal vem do tipo. */
  valorCentavos: number;
  data: DataISO;
  descricao: string;
  categoriaId: string | null;
  contaId: string | null;
  /** Só na transferência. */
  contaDestinoId: string | null;
  /** false = conta a pagar/receber ainda em aberto. */
  pago: boolean;
  /** Dia em que foi pago (quando `pago` virou true depois). */
  pagoEm: DataISO | null;
  parcelaGrupoId: string | null;
  parcelaNumero: number | null;
  parcelaTotal: number | null;
  recorrenciaId: string | null;
  /** Mês em que vence a fatura do cartão (só em compras no cartão). */
  mesFatura: MesISO | null;
  criadoEm: number;
}

export type TipoConta = 'corrente' | 'dinheiro' | 'poupanca' | 'cartao';

export interface Conta {
  id: string;
  nome: string;
  tipo: TipoConta;
  saldoInicialCentavos: number;
  /** Mantido por incremento atômico a cada lançamento pago. Cartão fica negativo (deve). */
  saldoCentavos: number;
  diaFechamento: number | null;
  diaVencimento: number | null;
  limiteCentavos: number | null;
  arquivada: boolean;
  criadoEm: number;
}

export type GrupoCategoria = 'essencial' | 'desejo' | 'objetivo' | 'renda';

export interface Categoria {
  id: string;
  nome: string;
  icone: string;
  tipo: 'despesa' | 'receita';
  grupo: GrupoCategoria;
  /** Quantas vezes foi usada (para mostrar as mais usadas primeiro). */
  usos: number;
  arquivada: boolean;
  ordem: number;
}

export interface Orcamento {
  /** Igual ao id da categoria. */
  id: string;
  categoriaId: string;
  limiteCentavos: number;
}

export interface Aporte {
  id: string;
  data: DataISO;
  valorCentavos: number;
  /** Semana do desafio de 52 semanas, quando for o caso. */
  semana?: number;
  /**
   * Conta de onde o dinheiro saiu. Quando presente, `id` deste aporte é o
   * mesmo id do lançamento (despesa) criado junto, em `usuarios/<perfil>/
   * financas/dados/transacoes` — é assim que ele aparece no extrato e no
   * "Saiu" do mês. Aportes antigos (antes desta mudança) não têm `contaId`
   * nem lançamento: só mudaram o "guardado" da meta.
   */
  contaId?: string | null;
}

export type TipoMeta = 'reserva' | 'viagem' | 'carro' | 'livre' | 'desafio52';

export interface Meta {
  id: string;
  nome: string;
  tipo: TipoMeta;
  alvoCentavos: number;
  guardadoCentavos: number;
  prazo: DataISO | null;
  criadaEm: DataISO;
  /** Desafio de 52 semanas: valor da semana 1 (a semana n guarda n x base). */
  baseSemanalCentavos: number | null;
  aportes: Aporte[];
}

export interface Divida {
  id: string;
  nome: string;
  saldoCentavos: number;
  /** Juros ao mês em %, ex.: 4.5 */
  taxaMensalPct: number;
  minimoCentavos: number;
}

export interface Recorrencia {
  id: string;
  tipo: 'despesa' | 'receita';
  valorCentavos: number;
  descricao: string;
  categoriaId: string | null;
  contaId: string | null;
  /** Dia do mês (1 a 31; em mês curto cai no último dia). */
  dia: number;
  ativa: boolean;
  /** Último mês para o qual já foi gerado o lançamento. */
  ultimoMes: MesISO | null;
  inicioMes: MesISO;
}

export type MetodoPlanejamento = '50-30-20' | 'envelopes' | 'pague-se-primeiro' | 'base-zero';

export interface ConfigFinancas {
  ocultarSempre: boolean;
  onboardingFeito: boolean;
  rendaMensalCentavos: number | null;
  metodo: MetodoPlanejamento | null;
  paguePrimeiroPct: number;
  /** Alertas dispensados: chave -> mês em que foram dispensados. */
  alertasDispensados: Record<string, MesISO>;
  categoriasCriadas: boolean;
}

export const CONFIG_PADRAO: ConfigFinancas = {
  ocultarSempre: false,
  onboardingFeito: false,
  rendaMensalCentavos: null,
  metodo: null,
  paguePrimeiroPct: 10,
  alertasDispensados: {},
  categoriasCriadas: false,
};

/** Agregado de um mês (documento `resumos/{AAAA-MM}`). */
export interface ResumoMensal {
  /** Receitas já recebidas. */
  entrou: number;
  /** Despesas já pagas. */
  saiu: number;
  /** Receitas previstas, ainda não recebidas. */
  aReceber: number;
  /** Despesas previstas, ainda não pagas. */
  aPagar: number;
  /** Despesas pagas por categoria. Soma = `saiu`. */
  porCategoria: Record<string, number>;
}

export const RESUMO_VAZIO: ResumoMensal = Object.freeze({
  entrou: 0,
  saiu: 0,
  aReceber: 0,
  aPagar: 0,
  porCategoria: Object.freeze({}) as Record<string, number>,
}) as ResumoMensal;
