// Busca global: função pura, sem acento e sem diferença de maiúscula.
// A tela só monta o índice com os dados que já tem e chama `buscar`.

export type TipoBusca = 'afazer' | 'compra' | 'pet' | 'lembrete' | 'tarefa' | 'lancamento';

export interface ItemBusca {
  id: string;
  tipo: TipoBusca;
  titulo: string;
  /** Segunda linha do resultado (quem, quando, qual pet). */
  detalhe: string;
  /** Rota do expo-router para onde o resultado leva. */
  rota: string;
}

export const ROTULO_TIPO: Record<TipoBusca, string> = {
  afazer: 'Afazer',
  compra: 'Compras',
  pet: 'Pets',
  lembrete: 'Lembrete',
  tarefa: 'Minha tarefa',
  lancamento: 'Finanças',
};

/** Minúsculas, sem acento e com espaços simples. "Pão de Açúcar" vira "pao de acucar". */
export function normalizar(texto: string | null | undefined): string {
  return (texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Procura `consulta` nos itens. Todas as palavras digitadas precisam aparecer
 * (em qualquer ordem). Quem começa pela consulta vem antes de quem só contém.
 * Consulta vazia devolve lista vazia: a tela mostra a dica em vez de tudo.
 */
export function buscar(itens: ItemBusca[], consulta: string, limite = 40): ItemBusca[] {
  const q = normalizar(consulta);
  if (!q) return [];
  const palavras = q.split(' ');
  const pontuados: { item: ItemBusca; pontos: number; ordem: number }[] = [];
  itens.forEach((item, ordem) => {
    const titulo = normalizar(item.titulo);
    const tudo = `${titulo} ${normalizar(item.detalhe)}`;
    if (!palavras.every((p) => tudo.includes(p))) return;
    let pontos = 1;
    if (titulo.startsWith(q)) pontos = 3;
    else if (titulo.includes(q)) pontos = 2;
    pontuados.push({ item, pontos, ordem });
  });
  return pontuados
    .sort((a, b) => b.pontos - a.pontos || a.ordem - b.ordem)
    .slice(0, limite)
    .map((p) => p.item);
}

// --- Montagem do índice ------------------------------------------------------

export interface FontesBusca {
  afazeres: { id: string; title: string; description?: string; assignedTo: string | null }[];
  itensCompras: { id: string; product: string; collected?: boolean }[];
  pets: { id: string; name: string; notes?: { id: string; subject: string; date: string }[] }[];
  lembretes: { id: string; subject: string; date: string; completed: boolean }[];
  tarefas: { id: string; title: string; completed: boolean }[];
  /** Lançamentos de Finanças: só vem preenchido se o módulo existir. */
  lancamentos?: { id: string; descricao: string; detalhe?: string }[];
  /** Nome das pessoas, para mostrar "da Amanda" no afazer. */
  nomeDaPessoa: (id: string) => string;
  /** Rota da Home do perfil, onde moram lembretes e tarefas. */
  rotaInicio: string;
}

export function montarIndice(f: FontesBusca): ItemBusca[] {
  const indice: ItemBusca[] = [];
  for (const a of f.afazeres) {
    indice.push({
      id: a.id,
      tipo: 'afazer',
      titulo: a.title,
      detalhe: [a.assignedTo ? f.nomeDaPessoa(a.assignedTo) : 'Sem responsável', a.description].filter(Boolean).join(' · '),
      rota: '/(home)/afazeres',
    });
  }
  for (const i of f.itensCompras) {
    indice.push({ id: i.id, tipo: 'compra', titulo: i.product, detalhe: i.collected ? 'Mercado · no carrinho' : 'Mercado · falta comprar', rota: '/listas/mercado' });
  }
  for (const p of f.pets) {
    indice.push({ id: p.id, tipo: 'pet', titulo: p.name, detalhe: 'Pet', rota: '/(home)/pets' });
    for (const n of Array.isArray(p.notes) ? p.notes : []) {
      indice.push({ id: `${p.id}:${n.id}`, tipo: 'pet', titulo: n.subject, detalhe: `${p.name} · ${n.date}`, rota: '/(home)/pets' });
    }
  }
  for (const l of f.lembretes) {
    indice.push({ id: l.id, tipo: 'lembrete', titulo: l.subject, detalhe: `${l.completed ? 'Concluído' : 'Em aberto'} · ${l.date}`, rota: f.rotaInicio });
  }
  for (const t of f.tarefas) {
    indice.push({ id: t.id, tipo: 'tarefa', titulo: t.title, detalhe: t.completed ? 'Concluída' : 'Pendente', rota: f.rotaInicio });
  }
  for (const l of f.lancamentos ?? []) {
    indice.push({ id: l.id, tipo: 'lancamento', titulo: l.descricao, detalhe: l.detalhe ?? 'Finanças', rota: '/(home)/financas' });
  }
  return indice;
}
