// Extrato: filtros, busca, agrupamento por dia, totais e ordenação da planilha.
import type { DataISO } from './datas';
import type { Categoria, Conta, TipoTransacao, Transacao } from './tipos';

export interface FiltrosExtrato {
  tipo: TipoTransacao | null;
  categoriaId: string | null;
  contaId: string | null;
  situacao: 'todas' | 'pago' | 'pendente';
  busca: string;
}

export const FILTROS_VAZIOS: FiltrosExtrato = { tipo: null, categoriaId: null, contaId: null, situacao: 'todas', busca: '' };

export function haFiltros(f: FiltrosExtrato): boolean {
  return !!(f.tipo || f.categoriaId || f.contaId || f.situacao !== 'todas' || f.busca.trim());
}

/** Minúsculas e sem acento: "Saúde" casa com "saude". */
export function normalizarTexto(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export function passaNosFiltros(t: Transacao, f: FiltrosExtrato, categorias: Categoria[], contas: Conta[]): boolean {
  if (f.tipo && t.tipo !== f.tipo) return false;
  if (f.categoriaId && t.categoriaId !== f.categoriaId) return false;
  if (f.contaId && t.contaId !== f.contaId && t.contaDestinoId !== f.contaId) return false;
  if (f.situacao === 'pago' && !t.pago) return false;
  if (f.situacao === 'pendente' && t.pago) return false;
  const q = normalizarTexto(f.busca);
  if (q) {
    const cat = categorias.find((c) => c.id === t.categoriaId)?.nome ?? '';
    const con = contas.find((c) => c.id === t.contaId)?.nome ?? '';
    const reais = (t.valorCentavos / 100).toFixed(2).replace('.', ',');
    const alvo = normalizarTexto(`${t.descricao} ${cat} ${con} ${reais}`);
    if (!alvo.includes(q)) return false;
  }
  return true;
}

/** Valor com sinal para somar: receita +, despesa −, transferência 0. */
export function valorComSinal(t: Pick<Transacao, 'tipo' | 'valorCentavos'>): number {
  if (t.tipo === 'receita') return t.valorCentavos;
  if (t.tipo === 'despesa') return -t.valorCentavos;
  return 0;
}

export interface TotaisExtrato {
  entrou: number;
  saiu: number;
  saldo: number;
  quantidade: number;
}

export function totaisDoExtrato(txs: Transacao[]): TotaisExtrato {
  let entrou = 0;
  let saiu = 0;
  for (const t of txs) {
    if (t.tipo === 'receita') entrou += t.valorCentavos;
    else if (t.tipo === 'despesa') saiu += t.valorCentavos;
  }
  return { entrou, saiu, saldo: entrou - saiu, quantidade: txs.length };
}

/** Do mais novo ao mais antigo; empate pelo momento em que foi criado. */
export function ordenarExtrato(txs: Transacao[]): Transacao[] {
  return [...txs].sort((a, b) => (a.data === b.data ? b.criadoEm - a.criadoEm || (a.id < b.id ? 1 : -1) : a.data < b.data ? 1 : -1));
}

export type ItemExtrato =
  | { chave: string; tipo: 'dia'; data: DataISO; saldoDoDia: number }
  | { chave: string; tipo: 'lancamento'; transacao: Transacao };

/** Lista achatada (cabeçalho do dia + lançamentos) pronta para a FlatList. */
export function agruparPorDia(txs: Transacao[]): ItemExtrato[] {
  const itens: ItemExtrato[] = [];
  let i = 0;
  const ordenado = ordenarExtrato(txs);
  while (i < ordenado.length) {
    const data = ordenado[i].data;
    const doDia: Transacao[] = [];
    while (i < ordenado.length && ordenado[i].data === data) {
      doDia.push(ordenado[i]);
      i += 1;
    }
    itens.push({ chave: `dia:${data}`, tipo: 'dia', data, saldoDoDia: doDia.reduce((s, t) => s + valorComSinal(t), 0) });
    for (const t of doDia) itens.push({ chave: `tx:${t.id}`, tipo: 'lancamento', transacao: t });
  }
  return itens;
}

// ---- Planilha ----------------------------------------------------------------

export type ColunaPlanilha = 'data' | 'descricao' | 'categoria' | 'conta' | 'valor';

export function ordenarPlanilha(
  txs: Transacao[],
  coluna: ColunaPlanilha,
  direcao: 'asc' | 'desc',
  categorias: Categoria[],
  contas: Conta[]
): Transacao[] {
  const nomeCat = (t: Transacao) => normalizarTexto(categorias.find((c) => c.id === t.categoriaId)?.nome ?? '');
  const nomeCon = (t: Transacao) => normalizarTexto(contas.find((c) => c.id === t.contaId)?.nome ?? '');
  const chave = (t: Transacao): string | number => {
    switch (coluna) {
      case 'data':
        return t.data;
      case 'descricao':
        return normalizarTexto(t.descricao);
      case 'categoria':
        return nomeCat(t);
      case 'conta':
        return nomeCon(t);
      case 'valor':
        return valorComSinal(t);
    }
  };
  const sinal = direcao === 'asc' ? 1 : -1;
  return [...txs].sort((a, b) => {
    const ka = chave(a);
    const kb = chave(b);
    if (ka < kb) return -1 * sinal;
    if (ka > kb) return 1 * sinal;
    return a.id < b.id ? -1 : 1;
  });
}
