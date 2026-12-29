// Agregados do resumo mensal.
//
// Cada lançamento tem um "efeito" (quanto soma em cada número do mês, no saldo
// da conta e no contador de uso da categoria). Criar = aplicar o efeito,
// excluir = aplicar o efeito invertido, editar = reverter o antigo + aplicar o
// novo. Como tudo é soma de inteiros, a conta sempre fecha ao centavo, e o
// serviço grava tudo de uma vez (um lote atômico com `increment`).
import { mesDe, type MesISO } from './datas';
import type { ResumoMensal, Transacao } from './tipos';

export interface DeltaResumo {
  entrou: number;
  saiu: number;
  aReceber: number;
  aPagar: number;
  porCategoria: Record<string, number>;
}

export interface Efeitos {
  /** mês -> variação dos agregados */
  resumos: Record<MesISO, DeltaResumo>;
  /** conta -> variação do saldo */
  contas: Record<string, number>;
  /** categoria -> variação do contador de uso */
  usos: Record<string, number>;
}

export function deltaVazio(): DeltaResumo {
  return { entrou: 0, saiu: 0, aReceber: 0, aPagar: 0, porCategoria: {} };
}

export function efeitosVazios(): Efeitos {
  return { resumos: {}, contas: {}, usos: {} };
}

function somaEm(mapa: Record<string, number>, chave: string, valor: number): void {
  mapa[chave] = (mapa[chave] ?? 0) + valor;
}

/** Efeito de UM lançamento (positivo). */
export function efeitosDaTransacao(tx: Transacao): Efeitos {
  const ef = efeitosVazios();
  const v = tx.valorCentavos;
  if (!Number.isInteger(v) || v < 0) throw new Error('Valor inválido no lançamento');

  if (tx.tipo === 'transferencia') {
    // Transferência só move dinheiro entre contas; não é gasto nem ganho.
    if (tx.pago) {
      if (tx.contaId) somaEm(ef.contas, tx.contaId, -v);
      if (tx.contaDestinoId) somaEm(ef.contas, tx.contaDestinoId, v);
    }
    return ef;
  }

  const d = deltaVazio();
  if (tx.tipo === 'despesa') {
    if (tx.pago) {
      d.saiu += v;
      if (tx.categoriaId) somaEm(d.porCategoria, tx.categoriaId, v);
      if (tx.contaId) somaEm(ef.contas, tx.contaId, -v);
    } else {
      d.aPagar += v;
    }
  } else {
    if (tx.pago) {
      d.entrou += v;
      if (tx.contaId) somaEm(ef.contas, tx.contaId, v);
    } else {
      d.aReceber += v;
    }
  }
  ef.resumos[mesDe(tx.data)] = d;
  if (tx.categoriaId) somaEm(ef.usos, tx.categoriaId, 1);
  return ef;
}

/** Soma dois efeitos (sem alterar os originais). `sinalB` = -1 para reverter B. */
export function combinarEfeitos(a: Efeitos, b: Efeitos, sinalB: 1 | -1 = 1): Efeitos {
  const r = efeitosVazios();
  const copiar = (origem: Efeitos, s: number) => {
    for (const [mes, d] of Object.entries(origem.resumos)) {
      const alvo = (r.resumos[mes] ??= deltaVazio());
      alvo.entrou += s * d.entrou;
      alvo.saiu += s * d.saiu;
      alvo.aReceber += s * d.aReceber;
      alvo.aPagar += s * d.aPagar;
      for (const [cat, valor] of Object.entries(d.porCategoria)) somaEm(alvo.porCategoria, cat, s * valor);
    }
    for (const [id, valor] of Object.entries(origem.contas)) somaEm(r.contas, id, s * valor);
    for (const [id, valor] of Object.entries(origem.usos)) somaEm(r.usos, id, s * valor);
  };
  copiar(a, 1);
  copiar(b, sinalB);
  return limparZeros(r);
}

/** Remove entradas zeradas e normaliza -0 para 0. */
export function limparZeros(ef: Efeitos): Efeitos {
  const r = efeitosVazios();
  for (const [mes, d] of Object.entries(ef.resumos)) {
    const porCategoria: Record<string, number> = {};
    for (const [cat, valor] of Object.entries(d.porCategoria)) if (valor !== 0) porCategoria[cat] = valor;
    const novo: DeltaResumo = {
      entrou: d.entrou + 0,
      saiu: d.saiu + 0,
      aReceber: d.aReceber + 0,
      aPagar: d.aPagar + 0,
      porCategoria,
    };
    const vazio =
      novo.entrou === 0 && novo.saiu === 0 && novo.aReceber === 0 && novo.aPagar === 0 && Object.keys(porCategoria).length === 0;
    if (!vazio) r.resumos[mes] = novo;
  }
  for (const [id, v] of Object.entries(ef.contas)) if (v !== 0) r.contas[id] = v;
  for (const [id, v] of Object.entries(ef.usos)) if (v !== 0) r.usos[id] = v;
  return r;
}

export interface PlanoDeEscrita {
  /** Lançamentos a gravar (criar ou sobrescrever). */
  gravar: Transacao[];
  /** Ids a apagar. */
  apagar: string[];
  efeitos: Efeitos;
}

/**
 * Monta o que precisa ser gravado para trocar `remover` por `inserir`.
 * Editar um lançamento = remover [antigo] + inserir [novo com o mesmo id].
 * Excluir = só remover. Criar = só inserir.
 */
export function planejarEscrita(entrada: { remover?: Transacao[]; inserir?: Transacao[] }): PlanoDeEscrita {
  const remover = entrada.remover ?? [];
  const inserir = entrada.inserir ?? [];
  let efeitos = efeitosVazios();
  for (const tx of remover) efeitos = combinarEfeitos(efeitos, efeitosDaTransacao(tx), -1);
  for (const tx of inserir) efeitos = combinarEfeitos(efeitos, efeitosDaTransacao(tx), 1);
  const idsInseridos = new Set(inserir.map((t) => t.id));
  return {
    gravar: inserir,
    apagar: remover.map((t) => t.id).filter((id) => !idsInseridos.has(id)),
    efeitos,
  };
}

/** Aplica uma variação a um resumo (usado na tela, de forma otimista, e nos testes). */
export function aplicarDelta(resumo: ResumoMensal | undefined, delta: DeltaResumo): ResumoMensal {
  const base = resumo ?? { entrou: 0, saiu: 0, aReceber: 0, aPagar: 0, porCategoria: {} };
  const porCategoria: Record<string, number> = { ...base.porCategoria };
  for (const [cat, valor] of Object.entries(delta.porCategoria)) {
    const novo = (porCategoria[cat] ?? 0) + valor;
    if (novo === 0) delete porCategoria[cat];
    else porCategoria[cat] = novo;
  }
  return {
    entrou: base.entrou + delta.entrou,
    saiu: base.saiu + delta.saiu,
    aReceber: base.aReceber + delta.aReceber,
    aPagar: base.aPagar + delta.aPagar,
    porCategoria,
  };
}

/** Cálculo "de cabeça" a partir de todos os lançamentos. Referência dos testes. */
export function calcularResumoDe(txs: Transacao[], mes: MesISO): ResumoMensal {
  let r: ResumoMensal = { entrou: 0, saiu: 0, aReceber: 0, aPagar: 0, porCategoria: {} };
  for (const tx of txs) {
    const ef = efeitosDaTransacao(tx).resumos[mes];
    if (mesDe(tx.data) === mes && ef) r = aplicarDelta(r, ef);
  }
  return r;
}

/** Quanto sobrou no mês: entrou - saiu (pode ser negativo). */
export function sobrouNoMes(r: ResumoMensal): number {
  return r.entrou - r.saiu;
}
