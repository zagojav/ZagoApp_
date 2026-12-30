// Acesso ao Firestore das Finanças. TUDO fica sob usuarios/{perfil}/financas/...
// (as regras só deixam o próprio dono entrar ali).
//
// Regra de ouro: lançamento e agregados mudam JUNTOS, no mesmo lote
// (writeBatch) ou na mesma transação (runTransaction), sempre com
// `increment`. Assim o resumo nunca fica diferente do extrato, nem se o app
// fechar no meio ou se dois aparelhos gravarem ao mesmo tempo.
import {
  arrayUnion, collection, doc, documentId, getDoc, getDocs, increment, limit, onSnapshot, orderBy, query, runTransaction, startAfter, where, writeBatch,
  type DocumentData, type DocumentReference, type QueryConstraint, type QueryDocumentSnapshot, type Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/services/firebase';
import { withTimeout } from '@/utils/withTimeout';
import { planejarEscrita, type DeltaResumo, type Efeitos, type PlanoDeEscrita } from '@/lib/financas/resumo';
import { lancamentoDaRecorrencia, mesesPendentesDaRecorrencia } from '@/lib/financas/lancamento';
import { normalizarTransacao } from '@/lib/financas/normalizar';
import type { Aporte, Conta, Recorrencia, Transacao } from '@/lib/financas/tipos';
import type { MesISO } from '@/lib/financas/datas';
import { primeiroDiaDoMes, ultimoDiaDoMes } from '@/lib/financas/datas';
import type { PersonId } from '@/types/database';

/** Tempo máximo de espera por qualquer gravação ou leitura. */
export const TEMPO_LIMITE_MS = 10_000;
export const TAMANHO_PAGINA = 30;

export const NOMES_COLECAO = ['transacoes', 'resumos', 'contas', 'categorias', 'orcamentos', 'metas', 'dividas', 'recorrencias'] as const;
export type NomeColecao = (typeof NOMES_COLECAO)[number];

export const colecaoDe = (perfil: PersonId, nome: NomeColecao) => collection(db, 'usuarios', perfil, 'financas', 'dados', nome);
export const docDe = (perfil: PersonId, nome: NomeColecao, id: string) => doc(db, 'usuarios', perfil, 'financas', 'dados', nome, id);
export const docConfig = (perfil: PersonId) => doc(db, 'usuarios', perfil, 'financas', 'config');

/** Id novo, gerado no aparelho (não vai à rede). */
export const novoId = (perfil: PersonId, nome: NomeColecao = 'transacoes'): string => doc(colecaoDe(perfil, nome)).id;

const comTempo = <T>(p: Promise<T>): Promise<T> => withTimeout(p, TEMPO_LIMITE_MS, 'Tempo de conexão esgotado.');

// ---- Conversões ----------------------------------------------------------------

export function transacaoParaFirestore(t: Transacao): DocumentData {
  const { id: _id, ...resto } = t;
  void _id;
  return resto;
}

/** Quais contas e categorias existem: só mexemos em documentos que existem de verdade. */
export interface Conhecidos {
  contas: Set<string>;
  categorias: Set<string>;
}

interface Escritor {
  set: (ref: DocumentReference, data: DocumentData, opcoes?: { merge: boolean }) => unknown;
}

function dadosDoResumo(d: DeltaResumo): DocumentData {
  const o: DocumentData = { atualizadoEm: Date.now() };
  for (const k of ['entrou', 'saiu', 'aReceber', 'aPagar'] as const) if (d[k] !== 0) o[k] = increment(d[k]);
  const porCategoria: DocumentData = {};
  for (const [cat, v] of Object.entries(d.porCategoria)) if (v !== 0) porCategoria[cat] = increment(v);
  if (Object.keys(porCategoria).length) o.porCategoria = porCategoria;
  return o;
}

/** Grava as variações de resumo, saldo das contas e uso das categorias. */
function escreverEfeitos(w: Escritor, perfil: PersonId, ef: Efeitos, conhecidos: Conhecidos): void {
  for (const [mes, delta] of Object.entries(ef.resumos)) w.set(docDe(perfil, 'resumos', mes), dadosDoResumo(delta), { merge: true });
  for (const [id, v] of Object.entries(ef.contas)) {
    if (conhecidos.contas.has(id)) w.set(docDe(perfil, 'contas', id), { saldoCentavos: increment(v) }, { merge: true });
  }
  for (const [id, v] of Object.entries(ef.usos)) {
    if (conhecidos.categorias.has(id)) w.set(docDe(perfil, 'categorias', id), { usos: increment(v) }, { merge: true });
  }
}

function escreverPlano(w: Escritor & { delete: (ref: DocumentReference) => unknown }, perfil: PersonId, plano: PlanoDeEscrita, c: Conhecidos): void {
  for (const t of plano.gravar) w.set(docDe(perfil, 'transacoes', t.id), transacaoParaFirestore(t));
  for (const id of plano.apagar) w.delete(docDe(perfil, 'transacoes', id));
  escreverEfeitos(w, perfil, plano.efeitos, c);
}

// ---- Lançamentos -----------------------------------------------------------------

/** Cria lançamentos (e, opcionalmente, a recorrência) em UM lote atômico. */
export async function criarLancamentos(
  perfil: PersonId,
  txs: Transacao[],
  conhecidos: Conhecidos,
  recorrencia?: Recorrencia
): Promise<void> {
  const plano = planejarEscrita({ inserir: txs });
  const lote = writeBatch(db);
  escreverPlano(lote as never, perfil, plano, conhecidos);
  if (recorrencia) {
    const { id, ...dados } = recorrencia;
    lote.set(docDe(perfil, 'recorrencias', id), dados);
  }
  await comTempo(lote.commit());
}

/** Lançamentos do mesmo grupo de parcelas (só os ids, para depois reler com segurança). */
export async function idsDoGrupo(perfil: PersonId, grupoId: string): Promise<string[]> {
  const snap = await comTempo(getDocs(query(colecaoDe(perfil, 'transacoes'), where('parcelaGrupoId', '==', grupoId))));
  return snap.docs.map((d) => d.id);
}

export interface Troca {
  /** O que sai (como está no servidor agora). */
  remover: Transacao[];
  /** O que entra no lugar (mesmo id = edição). */
  inserir: Transacao[];
}

/**
 * Lê `ids` DENTRO de uma transação (outro aparelho pode ter mudado algo) e
 * troca o que `construir` mandar remover pelo que mandar inserir. Lançamentos
 * lidos que `construir` não citar ficam intocados. Resumo, saldo e uso das
 * categorias são ajustados na mesma transação.
 */
export async function trocarLancamentos(
  perfil: PersonId,
  ids: string[],
  construir: (atuais: Transacao[]) => Troca,
  conhecidos: Conhecidos
): Promise<{ antes: Transacao[]; depois: Transacao[] }> {
  return comTempo(
    runTransaction(db, async (t) => {
      const snaps = await Promise.all(ids.map((id) => t.get(docDe(perfil, 'transacoes', id))));
      const atuais = snaps.filter((s) => s.exists()).map((s) => normalizarTransacao(s.id, s.data() as DocumentData));
      const { remover, inserir } = construir(atuais);
      escreverPlano(t as never, perfil, planejarEscrita({ remover, inserir }), conhecidos);
      return { antes: remover, depois: inserir };
    })
  );
}


// ---- Extrato paginado -------------------------------------------------------------

export interface FiltroServidor {
  campo: 'categoriaId' | 'tipo' | 'pago';
  valor: string | boolean;
}

export interface PaginaExtrato {
  itens: Transacao[];
  cursor: QueryDocumentSnapshot | null;
  fim: boolean;
}

export async function buscarPagina(
  perfil: PersonId,
  mes: MesISO,
  filtro: FiltroServidor | null,
  cursor: QueryDocumentSnapshot | null,
  tamanho = TAMANHO_PAGINA
): Promise<PaginaExtrato> {
  const regras: QueryConstraint[] = [];
  if (filtro) regras.push(where(filtro.campo, '==', filtro.valor));
  regras.push(where('data', '>=', primeiroDiaDoMes(mes)), where('data', '<=', ultimoDiaDoMes(mes)), orderBy('data', 'desc'));
  if (cursor) regras.push(startAfter(cursor));
  regras.push(limit(tamanho));
  const snap = await comTempo(getDocs(query(colecaoDe(perfil, 'transacoes'), ...regras)));
  return {
    itens: snap.docs.map((d) => normalizarTransacao(d.id, d.data())),
    cursor: snap.docs.length ? snap.docs[snap.docs.length - 1] : cursor,
    fim: snap.docs.length < tamanho,
  };
}

/** Todos os lançamentos, em páginas de 500 (exportação). */
export async function buscarTodas(perfil: PersonId): Promise<Transacao[]> {
  const todas: Transacao[] = [];
  let cursor: QueryDocumentSnapshot | null = null;
  for (let i = 0; i < 200; i++) {
    const regras: QueryConstraint[] = [orderBy('data', 'desc')];
    if (cursor) regras.push(startAfter(cursor));
    regras.push(limit(500));
    const snap = await comTempo(getDocs(query(colecaoDe(perfil, 'transacoes'), ...regras)));
    for (const d of snap.docs) todas.push(normalizarTransacao(d.id, d.data()));
    if (snap.docs.length < 500) break;
    cursor = snap.docs[snap.docs.length - 1];
  }
  return todas;
}

/** Compras de um cartão numa fatura (para mostrar o total aberto). */
export async function comprasDaFatura(perfil: PersonId, contaId: string, mesFatura: MesISO): Promise<Transacao[]> {
  const snap = await comTempo(
    getDocs(query(colecaoDe(perfil, 'transacoes'), where('contaId', '==', contaId), where('mesFatura', '==', mesFatura), limit(500)))
  );
  return snap.docs.map((d) => normalizarTransacao(d.id, d.data()));
}

// ---- Listeners (um por coleção, compartilhados pelo contexto) ---------------------------

export function ouvirColecao(
  perfil: PersonId,
  nome: NomeColecao,
  aoMudar: (docs: { id: string; dados: DocumentData }[]) => void,
  aoFalhar: (e: unknown) => void,
  restricoes: QueryConstraint[] = []
): Unsubscribe {
  return onSnapshot(
    query(colecaoDe(perfil, nome), ...restricoes),
    (snap) => aoMudar(snap.docs.map((d) => ({ id: d.id, dados: d.data() }))),
    aoFalhar
  );
}

export const restricaoResumos = (): QueryConstraint[] => [orderBy(documentId(), 'desc'), limit(36)];
export const restricaoPendentes = (): QueryConstraint[] => [where('pago', '==', false), orderBy('data', 'asc'), limit(300)];

/** Mesma leitura de `ouvirColecao`, mas uma vez só (para o botão "Tentar de novo" de um único cartão). */
export async function lerColecaoUmaVez(
  perfil: PersonId,
  nome: NomeColecao,
  restricoes: QueryConstraint[] = []
): Promise<{ id: string; dados: DocumentData }[]> {
  const snap = await comTempo(getDocs(query(colecaoDe(perfil, nome), ...restricoes)));
  return snap.docs.map((d) => ({ id: d.id, dados: d.data() }));
}

/** Mesma leitura de `ouvirConfig`, mas uma vez só. */
export async function lerConfigUmaVez(perfil: PersonId): Promise<DocumentData | undefined> {
  const snap = await comTempo(getDoc(docConfig(perfil)));
  return snap.exists() ? snap.data() : undefined;
}

export function ouvirConfig(perfil: PersonId, aoMudar: (dados: DocumentData | undefined) => void, aoFalhar: (e: unknown) => void): Unsubscribe {
  return onSnapshot(docConfig(perfil), (snap) => aoMudar(snap.exists() ? snap.data() : undefined), aoFalhar);
}

// ---- Documentos simples --------------------------------------------------------------

export async function gravarDocumento(perfil: PersonId, nome: NomeColecao, id: string, dados: DocumentData, mesclar = false): Promise<void> {
  const lote = writeBatch(db);
  lote.set(docDe(perfil, nome, id), dados, { merge: mesclar });
  await comTempo(lote.commit());
}

export async function gravarConfig(perfil: PersonId, dados: DocumentData): Promise<void> {
  const lote = writeBatch(db);
  lote.set(docConfig(perfil), dados, { merge: true });
  await comTempo(lote.commit());
}

export async function apagarDocumento(perfil: PersonId, nome: NomeColecao, id: string): Promise<void> {
  const lote = writeBatch(db);
  lote.delete(docDe(perfil, nome, id));
  await comTempo(lote.commit());
}

/** Vários documentos de uma vez (um lote). */
export async function gravarVarios(perfil: PersonId, itens: { nome: NomeColecao; id: string; dados: DocumentData; mesclar?: boolean }[]): Promise<void> {
  for (let i = 0; i < itens.length; i += 400) {
    const lote = writeBatch(db);
    for (const it of itens.slice(i, i + 400)) lote.set(docDe(perfil, it.nome, it.id), it.dados, { merge: !!it.mesclar });
    await comTempo(lote.commit());
  }
}

/** Primeira abertura: categorias padrão e uma conta "Carteira", de uma vez só. */
export async function criarBasePadrao(
  perfil: PersonId,
  categorias: { id: string; dados: DocumentData }[],
  conta: { id: string; dados: DocumentData } | null
): Promise<void> {
  const lote = writeBatch(db);
  for (const c of categorias) lote.set(docDe(perfil, 'categorias', c.id), c.dados);
  if (conta) lote.set(docDe(perfil, 'contas', conta.id), conta.dados);
  lote.set(docConfig(perfil), { categoriasCriadas: true }, { merge: true });
  await comTempo(lote.commit());
}

// ---- Recorrências ----------------------------------------------------------------------

/**
 * Gera os lançamentos que faltam das recorrências ativas. O id do lançamento
 * é fixo por (recorrência, mês) e a transação confere se já existe, então
 * abrir o app em dois aparelhos ao mesmo tempo não duplica nada.
 */
export async function gerarRecorrencias(perfil: PersonId, recorrencias: Recorrencia[], contas: Conta[], hoje: string, conhecidos: Conhecidos): Promise<number> {
  let geradas = 0;
  for (const rec of recorrencias) {
    for (const mes of mesesPendentesDaRecorrencia(rec, hoje)) {
      const conta = contas.find((c) => c.id === rec.contaId);
      const tx = lancamentoDaRecorrencia(rec, mes, hoje, conta, Date.now());
      const criou = await comTempo(
        runTransaction(db, async (t) => {
          const existente = await t.get(docDe(perfil, 'transacoes', tx.id));
          if (!existente.exists()) {
            escreverPlano(t as never, perfil, planejarEscrita({ inserir: [tx] }), conhecidos);
          }
          t.set(docDe(perfil, 'recorrencias', rec.id), { ultimoMes: mes }, { merge: true });
          return !existente.exists();
        })
      );
      if (criou) geradas += 1;
    }
  }
  return geradas;
}

// ---- Apagar tudo ---------------------------------------------------------------------------

/** Apaga TODAS as finanças da pessoa. Só quem chama depois de confirmação dupla. */
export async function apagarTudo(perfil: PersonId): Promise<void> {
  for (const nome of NOMES_COLECAO) {
    const snap = await comTempo(getDocs(colecaoDe(perfil, nome)));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const lote = writeBatch(db);
      for (const d of snap.docs.slice(i, i + 400)) lote.delete(d.ref);
      await comTempo(lote.commit());
    }
  }
  const lote = writeBatch(db);
  lote.delete(docConfig(perfil));
  await comTempo(lote.commit());
}

// ---- Metas ---------------------------------------------------------------------------------

/**
 * Guarda o aporte na meta e, quando ele tem conta (ver lib/financas/lancamento.ts
 * `lancamentoDoAporte`), grava também o lançamento (despesa já paga) no mesmo
 * lote: o dinheiro sai de verdade da conta e do "Sobrou" do mês.
 */
export async function aportarComLancamento(perfil: PersonId, metaId: string, aporte: Aporte, transacao: Transacao | null, conhecidos: Conhecidos): Promise<void> {
  const lote = writeBatch(db);
  if (transacao) escreverPlano(lote as never, perfil, planejarEscrita({ inserir: [transacao] }), conhecidos);
  lote.set(docDe(perfil, 'metas', metaId), { guardadoCentavos: increment(aporte.valorCentavos), aportes: arrayUnion(aporte) }, { merge: true });
  await comTempo(lote.commit());
}

/**
 * Remove um aporte do histórico e devolve o valor ao "guardado". Quando o
 * aporte tinha conta (e, portanto, um lançamento vinculado — mesmo id),
 * desfaz o lançamento e os efeitos dele (resumo e saldo da conta) na mesma
 * transação, pra nunca ficar um sem o outro.
 */
export async function removerAporte(perfil: PersonId, metaId: string, aporteId: string, conhecidos: Conhecidos): Promise<void> {
  await comTempo(
    runTransaction(db, async (t) => {
      const ref = docDe(perfil, 'metas', metaId);
      const snap = await t.get(ref);
      if (!snap.exists()) return;
      const dados = snap.data();
      const aportes = Array.isArray(dados.aportes) ? (dados.aportes as { id?: string; valorCentavos?: number; data?: string; contaId?: string }[]) : [];
      const alvo = aportes.find((a) => a.id === aporteId);
      if (!alvo) return;
      const guardado = typeof dados.guardadoCentavos === 'number' ? dados.guardadoCentavos : 0;
      t.set(
        ref,
        { aportes: aportes.filter((a) => a.id !== aporteId), guardadoCentavos: Math.max(0, guardado - (alvo.valorCentavos ?? 0)) },
        { merge: true }
      );
      if (alvo.contaId && typeof alvo.valorCentavos === 'number' && typeof alvo.data === 'string') {
        const transacao = normalizarTransacao(alvo.id ?? aporteId, {
          tipo: 'despesa',
          valorCentavos: alvo.valorCentavos,
          data: alvo.data,
          pago: true,
          contaId: alvo.contaId,
          categoriaId: null,
        });
        escreverPlano(t as never, perfil, planejarEscrita({ remover: [transacao] }), conhecidos);
      }
    })
  );
}
