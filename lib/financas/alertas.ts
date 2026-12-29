// Alertas determinísticos: mesmas entradas, mesmos avisos. Nada de IA nem de
// "achismo": cada regra é uma conta simples e está testada.
import { diaDe, diasNoMes, diferencaDias, mesDe, type DataISO, type MesISO } from './datas';
import { formatarBRL } from './dinheiro';
import type { Categoria, Meta, Orcamento, ResumoMensal, Transacao } from './tipos';

export type NivelAlerta = 'info' | 'atencao' | 'urgente';

export interface Alerta {
  /** Estável: serve para dispensar o aviso naquele mês. */
  id: string;
  nivel: NivelAlerta;
  titulo: string;
  texto: string;
}

export interface EntradaAlertas {
  hoje: DataISO;
  /** Mês que está na tela. Só o mês atual gera alertas. */
  mes: MesISO;
  resumo: ResumoMensal;
  resumoAnterior?: ResumoMensal;
  orcamentos: Orcamento[];
  categorias: Categoria[];
  /** Lançamentos com `pago = false`. */
  pendentes: Transacao[];
  metas: Meta[];
  dispensados: Record<string, MesISO>;
}

/** A meta está atrás do ritmo que levaria ao prazo? */
export function metaAtrasada(meta: Meta, hoje: DataISO): boolean {
  if (!meta.prazo || meta.guardadoCentavos >= meta.alvoCentavos) return false;
  const total = diferencaDias(meta.criadaEm, meta.prazo);
  if (total <= 0) return hoje > meta.prazo;
  const decorrido = Math.max(0, Math.min(total, diferencaDias(meta.criadaEm, hoje)));
  const esperado = Math.floor((meta.alvoCentavos * decorrido) / total);
  // Folga de 5% do alvo antes de cobrar.
  return meta.guardadoCentavos < esperado - Math.floor(meta.alvoCentavos * 0.05);
}

/** Projeção de saídas até o fim do mês, no ritmo atual. */
export function projecaoDeSaidas(saiuCentavos: number, hoje: DataISO): number {
  const dia = diaDe(hoje);
  return Math.round((saiuCentavos / dia) * diasNoMes(mesDe(hoje)));
}

export function gerarAlertas(e: EntradaAlertas): Alerta[] {
  if (e.mes !== mesDe(e.hoje)) return [];
  const lista: Alerta[] = [];
  const nome = (id: string) => e.categorias.find((c) => c.id === id)?.nome ?? 'Categoria';

  // 1) Orçamento: 80% e 100%
  for (const o of e.orcamentos) {
    if (o.limiteCentavos <= 0) continue;
    const gasto = e.resumo.porCategoria[o.categoriaId] ?? 0;
    const pct = (gasto * 100) / o.limiteCentavos;
    if (pct >= 100) {
      lista.push({
        id: `orc100:${o.categoriaId}`,
        nivel: 'urgente',
        titulo: `${nome(o.categoriaId)}: limite estourado`,
        texto: `Você gastou ${formatarBRL(gasto)} de ${formatarBRL(o.limiteCentavos)}.`,
      });
    } else if (pct >= 80) {
      lista.push({
        id: `orc80:${o.categoriaId}`,
        nivel: 'atencao',
        titulo: `${nome(o.categoriaId)}: perto do limite`,
        texto: `Já foram ${Math.floor(pct)}% do limite. Restam ${formatarBRL(o.limiteCentavos - gasto)}.`,
      });
    }
  }

  // 2) Contas vencendo em até 3 dias (e atrasadas)
  const despesas = e.pendentes.filter((t) => !t.pago && t.tipo === 'despesa');
  const atrasadas = despesas.filter((t) => t.data < e.hoje);
  const vencendo = despesas.filter((t) => t.data >= e.hoje && diferencaDias(e.hoje, t.data) <= 3);
  if (atrasadas.length) {
    const total = atrasadas.reduce((s, t) => s + t.valorCentavos, 0);
    lista.push({
      id: 'conta-atrasada',
      nivel: 'urgente',
      titulo: atrasadas.length === 1 ? '1 conta atrasada' : `${atrasadas.length} contas atrasadas`,
      texto: `Somam ${formatarBRL(total)}. Marque como paga quando pagar.`,
    });
  }
  if (vencendo.length) {
    const total = vencendo.reduce((s, t) => s + t.valorCentavos, 0);
    lista.push({
      id: 'conta-vencendo',
      nivel: 'atencao',
      titulo: vencendo.length === 1 ? '1 conta vence em até 3 dias' : `${vencendo.length} contas vencem em até 3 dias`,
      texto: `Somam ${formatarBRL(total)}.`,
    });
  }

  // 3) Categoria acima do mês anterior (pelo menos 20% e R$ 50 a mais)
  if (e.resumoAnterior) {
    for (const [cat, atual] of Object.entries(e.resumo.porCategoria)) {
      const antes = e.resumoAnterior.porCategoria[cat] ?? 0;
      if (antes > 0 && atual > antes && atual - antes >= 5000 && atual >= antes * 1.2) {
        lista.push({
          id: `acima:${cat}`,
          nivel: 'info',
          titulo: `${nome(cat)} acima do mês passado`,
          texto: `${formatarBRL(atual)} agora contra ${formatarBRL(antes)} no mês anterior.`,
        });
      }
    }
  }

  // 4) Meta atrasada
  for (const m of e.metas) {
    if (metaAtrasada(m, e.hoje)) {
      lista.push({
        id: `meta:${m.id}`,
        nivel: 'atencao',
        titulo: `Meta "${m.nome}" atrasada`,
        texto: `Você tem ${formatarBRL(m.guardadoCentavos)} de ${formatarBRL(m.alvoCentavos)}. Vale fazer um aporte.`,
      });
    }
  }

  // 5) Ritmo diário: no ritmo atual, as saídas passam do que entrou
  if (diaDe(e.hoje) >= 5 && e.resumo.entrou > 0 && e.resumo.saiu > 0) {
    const projecao = projecaoDeSaidas(e.resumo.saiu, e.hoje);
    if (projecao > e.resumo.entrou) {
      lista.push({
        id: 'ritmo',
        nivel: 'atencao',
        titulo: 'Gastando mais rápido que o mês',
        texto: `No ritmo de hoje, o mês fecha com ${formatarBRL(projecao)} de saídas e ${formatarBRL(e.resumo.entrou)} de entradas.`,
      });
    }
  }

  return lista.filter((a) => e.dispensados[a.id] !== e.mes);
}
