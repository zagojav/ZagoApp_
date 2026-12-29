// Cálculos do dia a dia: quanto pode gastar, simuladores de dívida e de meta,
// e a divisão da renda pelos métodos de planejamento. Tudo em centavos.
import { adicionarMesesAoMes, diasRestantesNoMes, mesDe, type DataISO, type MesISO } from './datas';
import { aplicarPercentual } from './dinheiro';
import { PESO_SUGERIDO } from './categoriasPadrao';
import type { Categoria, MetodoPlanejamento } from './tipos';

// ---- Pode gastar por dia ----------------------------------------------------

/** (base) / dias restantes no mês, contando hoje. Nunca negativo. */
export function podeGastarPorDia(baseCentavos: number, hoje: DataISO): number {
  const dias = Math.max(1, diasRestantesNoMes(hoje));
  return Math.max(0, Math.floor(baseCentavos / dias));
}

/**
 * Base do "pode gastar por dia": o que sobrou (já descontando as contas que
 * ainda vão sair) ou, se houver orçamento, o que resta dele — o que for menor.
 */
export function baseParaGastar(p: { sobrouCentavos: number; aPagarCentavos: number; orcamentoRestanteCentavos: number | null }): number {
  const livre = p.sobrouCentavos - p.aPagarCentavos;
  return p.orcamentoRestanteCentavos === null ? livre : Math.min(livre, p.orcamentoRestanteCentavos);
}

// ---- Dívidas: bola de neve x avalanche ---------------------------------------

export type EstrategiaDivida = 'bola-de-neve' | 'avalanche';

export interface DividaSimulada {
  id: string;
  saldoCentavos: number;
  taxaMensalPct: number;
  minimoCentavos: number;
}

export interface ResultadoDividas {
  viavel: boolean;
  meses: number;
  jurosTotaisCentavos: number;
  /** Mês (1 = primeiro) em que cada dívida some. */
  quitadoNoMes: { id: string; mes: number }[];
}

const LIMITE_MESES = 600;

/**
 * Bola de neve: ataca primeiro o MENOR saldo (vitórias rápidas).
 * Avalanche: ataca primeiro os MAIORES juros (paga menos juros no total).
 * Nas duas, o orçamento mensal é fixo (mínimos + extra): quando uma dívida
 * some, o mínimo dela passa a reforçar a próxima.
 */
export function simularDividas(dividas: DividaSimulada[], extraMensalCentavos: number, estrategia: EstrategiaDivida): ResultadoDividas {
  const ativas = dividas.filter((d) => d.saldoCentavos > 0).map((d) => ({ ...d }));
  const orcamento = ativas.reduce((s, d) => s + Math.max(0, d.minimoCentavos), 0) + Math.max(0, extraMensalCentavos);
  const quitado: { id: string; mes: number }[] = [];
  let juros = 0;
  let mes = 0;

  while (ativas.some((d) => d.saldoCentavos > 0) && mes < LIMITE_MESES) {
    mes += 1;
    for (const d of ativas) {
      if (d.saldoCentavos <= 0) continue;
      const j = Math.round((d.saldoCentavos * d.taxaMensalPct) / 100);
      d.saldoCentavos += j;
      juros += j;
    }
    let restante = orcamento;
    // 1) mínimos
    for (const d of ativas) {
      if (d.saldoCentavos <= 0) continue;
      const pago = Math.min(d.saldoCentavos, Math.max(0, d.minimoCentavos), restante);
      d.saldoCentavos -= pago;
      restante -= pago;
    }
    // 2) o que sobrou vai para a prioridade
    const ordem = ativas
      .filter((d) => d.saldoCentavos > 0)
      .sort((a, b) =>
        estrategia === 'bola-de-neve'
          ? a.saldoCentavos - b.saldoCentavos || b.taxaMensalPct - a.taxaMensalPct
          : b.taxaMensalPct - a.taxaMensalPct || a.saldoCentavos - b.saldoCentavos
      );
    for (const d of ordem) {
      if (restante <= 0) break;
      const pago = Math.min(d.saldoCentavos, restante);
      d.saldoCentavos -= pago;
      restante -= pago;
    }
    for (const d of ativas) {
      if (d.saldoCentavos <= 0 && !quitado.some((q) => q.id === d.id)) quitado.push({ id: d.id, mes });
    }
  }

  const viavel = !ativas.some((d) => d.saldoCentavos > 0);
  return { viavel, meses: viavel ? mes : 0, jurosTotaisCentavos: juros, quitadoNoMes: quitado };
}

// ---- Metas -------------------------------------------------------------------

/** "Guardando X por mês, chega em N meses". `null` se nunca chega (aporte zero). */
export function mesesParaMeta(p: { alvoCentavos: number; guardadoCentavos: number; aporteMensalCentavos: number }): number | null {
  const falta = p.alvoCentavos - p.guardadoCentavos;
  if (falta <= 0) return 0;
  if (p.aporteMensalCentavos <= 0) return null;
  return Math.ceil(falta / p.aporteMensalCentavos);
}

/** Quanto guardar por mês para chegar em `meses` meses. */
export function aporteParaMeta(p: { alvoCentavos: number; guardadoCentavos: number; meses: number }): number {
  const falta = p.alvoCentavos - p.guardadoCentavos;
  if (falta <= 0) return 0;
  return Math.ceil(falta / Math.max(1, p.meses));
}

/** Mês em que a meta fica pronta, guardando todo mês a partir deste. */
export function mesPrevisto(hoje: DataISO, meses: number): MesISO {
  return adicionarMesesAoMes(mesDe(hoje), meses);
}

/** Reserva de emergência = N meses de gastos fixos (padrão 6). */
export function reservaDeEmergencia(gastosFixosMensaisCentavos: number, meses = 6): number {
  return Math.max(0, gastosFixosMensaisCentavos) * meses;
}

/** Desafio das 52 semanas: na semana n guarda n x base. */
export function valorDaSemana(semana: number, baseCentavos: number): number {
  return semana * baseCentavos;
}

export function totalDoDesafio52(baseCentavos: number): number {
  return baseCentavos * ((52 * 53) / 2);
}

// ---- Métodos de planejamento ---------------------------------------------------

/** Divide `total` entre os pesos sem perder um centavo (o resto vai para o maior peso). */
export function distribuirProporcional(total: number, pesos: Record<string, number>): Record<string, number> {
  const ids = Object.keys(pesos).filter((k) => pesos[k] > 0);
  const soma = ids.reduce((s, k) => s + pesos[k], 0);
  const r: Record<string, number> = {};
  if (!ids.length || soma <= 0 || total <= 0) return r;
  let usado = 0;
  for (const k of ids) {
    r[k] = Math.floor((total * pesos[k]) / soma);
    usado += r[k];
  }
  const maior = ids.reduce((a, b) => (pesos[b] > pesos[a] ? b : a));
  r[maior] += total - usado;
  return r;
}

export interface Divisao503020 {
  necessidadesCentavos: number;
  desejosCentavos: number;
  guardarCentavos: number;
}

/** 50% necessidades, 30% desejos, 20% guardar (o resto de arredondamento vai para guardar). */
export function dividir503020(rendaCentavos: number): Divisao503020 {
  const necessidades = aplicarPercentual(rendaCentavos, 50);
  const desejos = aplicarPercentual(rendaCentavos, 30);
  return { necessidadesCentavos: necessidades, desejosCentavos: desejos, guardarCentavos: rendaCentavos - necessidades - desejos };
}

/** Pague-se primeiro: separa `pct`% da renda antes de qualquer gasto. */
export function pagueSePrimeiro(rendaCentavos: number, pct: number): { guardarCentavos: number; restanteCentavos: number } {
  const guardar = aplicarPercentual(rendaCentavos, pct);
  return { guardarCentavos: guardar, restanteCentavos: rendaCentavos - guardar };
}

export interface EntradaSugestao {
  metodo: MetodoPlanejamento;
  rendaCentavos: number;
  categorias: Categoria[];
  /** Gasto por categoria no mês anterior; quando existe, orienta a divisão. */
  gastoAnterior?: Record<string, number>;
  paguePrimeiroPct?: number;
}

function pesosDeDespesa(categorias: Categoria[], gastoAnterior?: Record<string, number>): Record<string, number> {
  const despesas = categorias.filter((c) => c.tipo === 'despesa' && !c.arquivada);
  const comHistorico = despesas.filter((c) => (gastoAnterior?.[c.id] ?? 0) > 0);
  const pesos: Record<string, number> = {};
  if (comHistorico.length >= 2) {
    for (const c of despesas) pesos[c.id] = gastoAnterior?.[c.id] ?? 0;
  } else {
    for (const c of despesas) pesos[c.id] = PESO_SUGERIDO[c.id] ?? 2;
  }
  return pesos;
}

/** Orçamento por categoria sugerido por cada método. A soma nunca passa da renda. */
export function sugerirOrcamentos(e: EntradaSugestao): Record<string, number> {
  const { rendaCentavos, categorias } = e;
  if (rendaCentavos <= 0) return {};
  const pesos = pesosDeDespesa(categorias, e.gastoAnterior);

  if (e.metodo === '50-30-20') {
    const div = dividir503020(rendaCentavos);
    const grupoDe = new Map(categorias.map((c) => [c.id, c.grupo]));
    const essenciais: Record<string, number> = {};
    const desejos: Record<string, number> = {};
    for (const [id, p] of Object.entries(pesos)) {
      const g = grupoDe.get(id);
      if (g === 'essencial') essenciais[id] = p;
      else if (g === 'desejo') desejos[id] = p;
      // 'objetivo' (ex.: doações) fica fora do limite: sai da parte de guardar/objetivos.
    }
    return { ...distribuirProporcional(div.necessidadesCentavos, essenciais), ...distribuirProporcional(div.desejosCentavos, desejos) };
  }
  if (e.metodo === 'envelopes') return distribuirProporcional(aplicarPercentual(rendaCentavos, 90), pesos);
  if (e.metodo === 'pague-se-primeiro') {
    return distribuirProporcional(pagueSePrimeiro(rendaCentavos, e.paguePrimeiroPct ?? 10).restanteCentavos, pesos);
  }
  // Base zero: toda a renda tem destino.
  return distribuirProporcional(rendaCentavos, pesos);
}

export const NOMES_METODO: Record<MetodoPlanejamento, string> = {
  '50-30-20': 'Regra 50/30/20',
  envelopes: 'Envelopes por categoria',
  'pague-se-primeiro': 'Pague-se primeiro',
  'base-zero': 'Base zero',
};
