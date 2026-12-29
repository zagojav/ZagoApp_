// "O que é de hoje": tudo em funções puras para dar para testar a virada do
// dia e o fuso sem abrir o app. As telas só chamam isto com os dados que já
// têm e desenham o resultado.
import type { PersonId } from '@/types/database';
import { dataDeChave, interpretarDataLivre, ordemDaData, type DataBR } from '@/lib/hoje/data';

// Tipos mínimos: o que a lógica realmente lê. Os documentos do Firestore
// (SharedActivity, Reminder, Pet) encaixam aqui sem conversão.
export interface AtividadeBasica {
  id: string;
  title: string;
  assignedTo: PersonId | null;
  frequency: 'daily' | 'weekly' | 'once';
  daysOfWeek?: number[];
  date: string | null;
  completions?: Record<string, unknown>;
}

export interface LembreteBasico {
  id: string;
  subject: string;
  date: string;
  completed: boolean;
}

export interface PetBasico {
  id: string;
  name: string;
  notes?: { id: string; subject: string; date: string }[];
}

/** 'DD/MM/YYYY' vira 'YYYY-MM-DD', a chave usada em `completions`. */
function chaveDeConclusao(chave: string): string {
  const [d, m, a] = chave.split('/');
  return `${a}-${m}-${d}`;
}

export interface AfazerDeHoje {
  id: string;
  titulo: string;
  feito: boolean;
}

/** A atividade acontece em `hoje`? (diária, semanal no dia da semana, ou única na data.) */
export function acontecemHoje(a: AtividadeBasica, hoje: DataBR): boolean {
  if (a.frequency === 'once') return a.date === hoje.chave;
  if (a.frequency === 'daily') return true;
  return Array.isArray(a.daysOfWeek) && a.daysOfWeek.includes(hoje.diaSemana);
}

/** Afazeres do dia desta pessoa, os pendentes primeiro. */
export function afazeresDeHoje(atividades: AtividadeBasica[], pessoa: PersonId, hoje: DataBR): AfazerDeHoje[] {
  const chave = chaveDeConclusao(hoje.chave);
  return atividades
    .filter((a) => a.assignedTo === pessoa && acontecemHoje(a, hoje))
    .map((a) => ({ id: a.id, titulo: a.title, feito: Boolean(a.completions?.[chave]) }))
    .sort((x, y) => Number(x.feito) - Number(y.feito));
}

export interface LembreteDoDia {
  id: string;
  assunto: string;
  data: string;
  /** 'atrasado' = a data já passou; 'hoje' = vence hoje. */
  situacao: 'atrasado' | 'hoje';
}

/**
 * Lembretes em aberto que venceram (data anterior a hoje) ou vencem hoje.
 * Lembrete com data que não dá para entender não entra: melhor omitir do que
 * acusar atraso errado. Atrasados vêm primeiro, do mais antigo.
 */
export function lembretesDoDia(lembretes: LembreteBasico[], hoje: DataBR): LembreteDoDia[] {
  const agora = ordemDaData(hoje);
  const saida: (LembreteDoDia & { ordem: number })[] = [];
  for (const l of lembretes) {
    if (l.completed) continue;
    const d = interpretarDataLivre(l.date, hoje);
    if (!d) continue;
    const ordem = ordemDaData(d);
    if (ordem > agora) continue;
    saida.push({
      id: l.id,
      assunto: l.subject || '(sem assunto)',
      data: l.date,
      situacao: ordem < agora ? 'atrasado' : 'hoje',
      ordem,
    });
  }
  return saida.sort((a, b) => a.ordem - b.ordem).map(({ ordem: _ordem, ...resto }) => resto);
}

export interface CuidadoDePet {
  petId: string;
  pet: string;
  notaId: string;
  assunto: string;
}

/** Anotações dos pets com a data de hoje (vacina, remédio, banho marcado). */
export function cuidadosDePets(pets: PetBasico[], hoje: DataBR): CuidadoDePet[] {
  const agora = ordemDaData(hoje);
  const saida: CuidadoDePet[] = [];
  for (const p of pets) {
    if (!Array.isArray(p.notes)) continue;
    for (const n of p.notes) {
      const d = interpretarDataLivre(n.date, hoje);
      if (d && ordemDaData(d) === agora) {
        saida.push({ petId: p.id, pet: p.name, notaId: n.id, assunto: n.subject || '(sem assunto)' });
      }
    }
  }
  return saida;
}

/** Itens da lista ainda não colocados no carrinho. */
export function itensPendentes(itens: { collected?: boolean }[]): number {
  return itens.filter((i) => !i.collected).length;
}

/** Conta que vence: formato que o módulo Finanças vai entregar ao painel. */
export interface ContaAVencer {
  id: string;
  descricao: string;
  /** 'DD/MM/YYYY' */
  vencimento: string;
  valorCentavos: number;
}

/** Contas pendentes que vencem hoje ou já venceram, as mais antigas primeiro. */
export function contasDoDia(contas: ContaAVencer[], hoje: DataBR): (ContaAVencer & { atrasada: boolean })[] {
  const agora = ordemDaData(hoje);
  return contas
    .map((c) => ({ c, d: dataDeChave(c.vencimento) }))
    .filter((x): x is { c: ContaAVencer; d: DataBR } => x.d !== null && ordemDaData(x.d) <= agora)
    .sort((a, b) => ordemDaData(a.d) - ordemDaData(b.d))
    .map(({ c, d }) => ({ ...c, atrasada: ordemDaData(d) < agora }));
}
