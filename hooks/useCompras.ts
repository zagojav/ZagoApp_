import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '@/services/firebase';
import { FAMILY_ID } from '@/constants/personProfiles';
import { withTimeout } from '@/utils/withTimeout';
import { logCompras } from '@/lib/compras/erros';
import { normalizarTexto, type ItemImportado, type PlanoImportacao } from '@/lib/compras/csv';
import type { RegistroPreco } from '@/lib/compras/redes';
import type { PersonId, ShoppingAisle, ShoppingUnit } from '@/types/database';

const TEMPO_GRAVACAO_MS = 10000;
const TAMANHO_LOTE = 400;

// --- Listas de compras ------------------------------------------------------

export interface ListaCompras {
  id: string;
  nome: string;
}

const LISTA_PADRAO: ListaCompras = { id: 'mercado', nome: 'Mercado' };

/** Listas do tipo mercado: a padrão ("mercado") mais as criadas por importação. */
export function useListasCompras() {
  const [extras, setExtras] = useState<ListaCompras[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'shopping_lists'), where('tipo', '==', 'mercado'));
    return onSnapshot(
      q,
      (snap) => {
        const listas = snap.docs
          .filter((d) => d.id !== LISTA_PADRAO.id)
          .map((d) => ({ id: d.id, nome: String(d.data().nome ?? d.id) }))
          .sort((a, b) => b.id.localeCompare(a.id));
        setExtras(listas);
      },
      (e) => {
        logCompras('escutar listas', e);
      }
    );
  }, []);

  const listas = useMemo(() => [LISTA_PADRAO, ...extras], [extras]);

  /** Cria uma lista nova com nome pela data, ex: "Compras de 29/12/2026". */
  const criarLista = useCallback(async (agora: Date = new Date()): Promise<ListaCompras> => {
    const dd = String(agora.getDate()).padStart(2, '0');
    const mm = String(agora.getMonth() + 1).padStart(2, '0');
    const hh = String(agora.getHours()).padStart(2, '0');
    const mi = String(agora.getMinutes()).padStart(2, '0');
    const nome = `Compras de ${dd}/${mm}/${agora.getFullYear()} ${hh}:${mi}`;
    const id = `mercado-${agora.getFullYear()}${mm}${dd}-${hh}${mi}${String(agora.getSeconds()).padStart(2, '0')}`;
    await withTimeout(setDoc(doc(db, 'shopping_lists', id), { nome, tipo: 'mercado', createdAt: serverTimestamp() }), TEMPO_GRAVACAO_MS);
    return { id, nome };
  }, []);

  return { listas, criarLista };
}

// --- Favoritos e histórico --------------------------------------------------

export interface Favorito {
  id: string;
  product: string;
  unit: ShoppingUnit;
  aisle: ShoppingAisle;
  quantity: number;
  favorito: boolean;
  vezes: number;
  usadoEm: number;
}

/** Id estável do documento: nome sem acento, só letras e números. */
export function idDoFavorito(produto: string): string {
  return normalizarTexto(produto).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'item';
}

export function useFavoritosCompras() {
  const [lista, setLista] = useState<Favorito[]>([]);

  useEffect(() => {
    return onSnapshot(
      collection(db, 'shopping_favorites'),
      (snap) => {
        const itens = snap.docs.map((d): Favorito => {
          const x = d.data();
          return {
            id: d.id,
            product: String(x.product ?? ''),
            unit: (x.unit as ShoppingUnit) ?? 'un',
            aisle: (x.aisle as ShoppingAisle) ?? 'Outros',
            quantity: typeof x.quantity === 'number' ? x.quantity : 1,
            favorito: x.favorito === true,
            vezes: typeof x.vezes === 'number' ? x.vezes : 0,
            usadoEm: (x.lastUsedAt as Timestamp | null)?.toMillis?.() ?? 0,
          };
        });
        // Favoritos primeiro; depois os usados mais recentemente.
        itens.sort((a, b) => Number(b.favorito) - Number(a.favorito) || b.usadoEm - a.usadoEm);
        setLista(itens);
      },
      (e) => {
        logCompras('escutar favoritos', e);
      }
    );
  }, []);

  /** Guarda o produto no histórico (e soma 1 no contador de usos). Falha em silêncio: não atrapalha a compra. */
  const registrarUso = useCallback(async (p: { product: string; unit: ShoppingUnit; aisle: ShoppingAisle; quantity: number }) => {
    try {
      const atual = lista.find((f) => f.id === idDoFavorito(p.product));
      await withTimeout(
        setDoc(
          doc(db, 'shopping_favorites', idDoFavorito(p.product)),
          {
            product: p.product,
            unit: p.unit,
            aisle: p.aisle,
            quantity: p.quantity,
            favorito: atual?.favorito ?? false,
            vezes: increment(1),
            lastUsedAt: serverTimestamp(),
          },
          { merge: true }
        ),
        TEMPO_GRAVACAO_MS
      );
    } catch (e) {
      logCompras('registrar uso', e);
    }
  }, [lista]);

  const alternarFavorito = useCallback(
    async (f: Pick<Favorito, 'id' | 'product' | 'unit' | 'aisle' | 'quantity' | 'favorito'>) => {
      await withTimeout(
        setDoc(
          doc(db, 'shopping_favorites', f.id),
          { product: f.product, unit: f.unit, aisle: f.aisle, quantity: f.quantity, favorito: !f.favorito, vezes: increment(0) },
          { merge: true }
        ),
        TEMPO_GRAVACAO_MS
      );
    },
    []
  );

  const remover = useCallback(async (id: string) => {
    await withTimeout(deleteDoc(doc(db, 'shopping_favorites', id)), TEMPO_GRAVACAO_MS);
  }, []);

  return { favoritos: lista, registrarUso, alternarFavorito, remover };
}

// --- Histórico de preço por rede -------------------------------------------

export function usePrecosPorRede() {
  const [registros, setRegistros] = useState<RegistroPreco[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'price_history'), orderBy('registeredAt', 'desc'), limit(500));
    return onSnapshot(
      q,
      (snap) => {
        setRegistros(
          snap.docs
            .map((d): RegistroPreco | null => {
              const x = d.data();
              const centavos = typeof x.priceCents === 'number' ? x.priceCents : Math.round(Number(x.price) * 100);
              if (!Number.isFinite(centavos) || typeof x.productKey !== 'string' || typeof x.market !== 'string') return null;
              return {
                productKey: x.productKey,
                market: x.market,
                priceCents: centavos,
                quantity: typeof x.quantity === 'number' && x.quantity > 0 ? x.quantity : 1,
                unit: String(x.unit ?? 'un'),
                quando: (x.registeredAt as Timestamp | null)?.toMillis?.() ?? Date.now(),
              };
            })
            .filter((r): r is RegistroPreco => r !== null)
        );
      },
      (e) => {
        logCompras('escutar precos', e);
      }
    );
  }, []);

  /** Anota o preço de um produto numa rede (um fato datado, como o resto de price_history). */
  const anotarPreco = useCallback(
    async (p: { product: string; unit: ShoppingUnit; rede: string; priceCents: number; pessoa: PersonId; pessoaNome: string }) => {
      await withTimeout(
        setDoc(doc(collection(db, 'price_history')), {
          familyId: FAMILY_ID,
          productKey: normalizarTexto(p.product),
          productName: p.product,
          market: p.rede,
          price: p.priceCents / 100,
          priceCents: p.priceCents,
          quantity: 1,
          unit: p.unit,
          registeredBy: p.pessoa,
          registeredByName: p.pessoaNome,
          registeredAt: serverTimestamp(),
        }),
        TEMPO_GRAVACAO_MS
      );
    },
    []
  );

  return { registros, anotarPreco };
}

// --- Importação em lotes ----------------------------------------------------

export interface ResultadoImportacao {
  importacaoId: string;
  criados: number;
  somados: { id: string; quantidadeAnterior: number }[];
  idsCriados: string[];
}

export interface PessoaImportacao {
  id: PersonId;
  nome: string;
}

/**
 * Grava o plano em lotes de até 400 operações (o limite do Firestore é 500).
 * Cada lote tem 10 s para confirmar. Os itens criados levam `importacaoId`,
 * que é o que permite desfazer só o que esta importação fez.
 */
export async function gravarImportacao(
  listId: string,
  plano: PlanoImportacao,
  quantidadesAtuais: Map<string, number>,
  pessoa: PessoaImportacao,
  aoProgredir: (feito: number, total: number) => void
): Promise<ResultadoImportacao> {
  const importacaoId = `imp-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const idsCriados: string[] = [];
  type Op = { tipo: 'criar'; item: ItemImportado; id: string } | { tipo: 'somar'; id: string; quantidadeNova: number };
  const ops: Op[] = [
    ...plano.criar.map((item): Op => ({ tipo: 'criar', item, id: doc(collection(db, 'shopping_lists', listId, 'items')).id })),
    ...plano.somar.map((s): Op => ({ tipo: 'somar', id: s.id, quantidadeNova: s.quantidadeNova })),
  ];
  const somados: ResultadoImportacao['somados'] = [];
  const total = ops.length;
  aoProgredir(0, total);

  for (let i = 0; i < ops.length; i += TAMANHO_LOTE) {
    const lote = writeBatch(db);
    const naoConfirmados: string[] = [];
    for (const op of ops.slice(i, i + TAMANHO_LOTE)) {
      const ref = doc(db, 'shopping_lists', listId, 'items', op.id);
      if (op.tipo === 'criar') {
        lote.set(ref, {
          product: op.item.product,
          quantity: op.item.quantity,
          unit: op.item.unit,
          quantityNote: null,
          category: 'Compra da semana',
          aisle: op.item.aisle,
          gtin: null,
          brand: null,
          targetMarket: op.item.rede,
          priceCents: op.item.priceCents,
          observacao: op.item.observacao,
          importacaoId,
          collected: false,
          collectedBy: null,
          collectedByName: null,
          collectedAt: null,
          addedBy: pessoa.id,
          addedByName: pessoa.nome,
          createdAt: serverTimestamp(),
        });
        naoConfirmados.push(op.id);
        // Preço com rede conhecida: entra no histórico de preços, como se tivesse
        // sido anotado à mão (ver anotarPreco). Sem rede, não dá pra comparar "mais
        // barata", então não anota.
        if (op.item.priceCents != null && op.item.priceCents > 0 && op.item.rede) {
          const totalCentavos = Math.round(op.item.priceCents * op.item.quantity);
          lote.set(doc(collection(db, 'price_history')), {
            familyId: FAMILY_ID,
            productKey: normalizarTexto(op.item.product),
            productName: op.item.product,
            market: op.item.rede,
            price: totalCentavos / 100,
            priceCents: totalCentavos,
            quantity: op.item.quantity,
            unit: op.item.unit,
            registeredBy: pessoa.id,
            registeredByName: pessoa.nome,
            importacaoId,
            registeredAt: serverTimestamp(),
          });
        }
      } else {
        lote.update(ref, { quantity: op.quantidadeNova });
      }
    }
    await withTimeout(lote.commit(), TEMPO_GRAVACAO_MS);
    // Só depois do commit o lote conta como feito (e entra no "desfazer").
    idsCriados.push(...naoConfirmados);
    for (const op of ops.slice(i, i + TAMANHO_LOTE)) {
      if (op.tipo === 'somar') somados.push({ id: op.id, quantidadeAnterior: quantidadesAtuais.get(op.id) ?? 1 });
    }
    aoProgredir(Math.min(i + TAMANHO_LOTE, total), total);
  }

  return { importacaoId, criados: idsCriados.length, somados, idsCriados };
}

/** Remove o que a importação criou (itens e preços anotados) e devolve a quantidade dos itens que ela tinha somado. */
export async function desfazerImportacao(listId: string, r: ResultadoImportacao): Promise<void> {
  // Remoções primeiro, em lotes. Se alguém já apagou um item, apagar de novo não dá erro.
  for (let i = 0; i < r.idsCriados.length; i += TAMANHO_LOTE) {
    const lote = writeBatch(db);
    for (const id of r.idsCriados.slice(i, i + TAMANHO_LOTE)) lote.delete(doc(db, 'shopping_lists', listId, 'items', id));
    await withTimeout(lote.commit(), TEMPO_GRAVACAO_MS);
  }
  // Preços anotados por esta importação (só existem para itens com rede).
  try {
    const precos = await withTimeout(getDocs(query(collection(db, 'price_history'), where('importacaoId', '==', r.importacaoId))), TEMPO_GRAVACAO_MS);
    for (let i = 0; i < precos.docs.length; i += TAMANHO_LOTE) {
      const lote = writeBatch(db);
      for (const d of precos.docs.slice(i, i + TAMANHO_LOTE)) lote.delete(d.ref);
      await withTimeout(lote.commit(), TEMPO_GRAVACAO_MS);
    }
  } catch (e) {
    logCompras('desfazer precos', e);
  }
  // Quantidades somadas voltam ao valor anterior, uma a uma: se o item sumiu
  // nesse meio tempo, só essa devolução falha e as outras seguem.
  for (const s of r.somados) {
    try {
      await withTimeout(updateDoc(doc(db, 'shopping_lists', listId, 'items', s.id), { quantity: s.quantidadeAnterior }), TEMPO_GRAVACAO_MS);
    } catch (e) {
      logCompras('desfazer soma', e);
    }
  }
}
