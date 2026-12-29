// Redes de mercado, preço por rede e texto para compartilhar. Lógica pura.
import { formatarCentavos, totalDoItemCentavos } from './dinheiro';
import { normalizarTexto } from './csv';

export interface RedeConhecida {
  nome: string;
  /** Domínio do site da rede, quando conhecido. */
  dominio: string | null;
  /**
   * Se a URL de busca interna do site foi confirmada. Hoje NENHUMA foi:
   * a pesquisa na web não mostrou o formato de busca de cada site, então o
   * botão faz uma busca no Google limitada ao domínio da rede
   * ("produto site:dominio"), que funciona sem depender do formato do site.
   */
  buscaConfirmada: boolean;
}

export const REDES_PADRAO: RedeConhecida[] = [
  { nome: 'Sonda', dominio: 'sondadelivery.com.br', buscaConfirmada: false },
  { nome: 'Assaí', dominio: 'assai.com.br', buscaConfirmada: false },
  { nome: 'Barbosa', dominio: 'barbosasupermercados.com.br', buscaConfirmada: false },
  { nome: 'São Vicente', dominio: null, buscaConfirmada: false },
];

/** Endereço para procurar o produto no site da rede (ou pelo nome da rede, se o domínio é desconhecido). */
export function urlBuscaRede(rede: string, produto: string): string {
  const conhecida = REDES_PADRAO.find((r) => normalizarTexto(r.nome) === normalizarTexto(rede));
  const termo = conhecida?.dominio ? `${produto} site:${conhecida.dominio}` : `${produto} ${rede} supermercado`;
  return `https://www.google.com/search?q=${encodeURIComponent(termo)}`;
}

export interface RegistroPreco {
  productKey: string;
  market: string;
  priceCents: number;
  quantity: number;
  unit: string;
  /** Quando foi anotado (milissegundos). */
  quando: number;
}

export interface SugestaoRede {
  rede: string;
  /** Centavos por unidade da lista (preço do registro dividido pela quantidade). */
  precoUnitarioCentavos: number;
  quando: number;
}

/**
 * Para cada rede, o preço mais recente do produto; devolve a mais barata.
 * Só compara registros na mesma unidade do item (kg com kg, un com un).
 */
export function sugerirMaisBarata(
  registros: RegistroPreco[],
  productKey: string,
  unidade: string
): SugestaoRede | null {
  const ultimoPorRede = new Map<string, RegistroPreco>();
  for (const r of registros) {
    if (r.productKey !== productKey || r.unit !== unidade || r.quantity <= 0) continue;
    const chave = normalizarTexto(r.market);
    const atual = ultimoPorRede.get(chave);
    if (!atual || r.quando > atual.quando) ultimoPorRede.set(chave, r);
  }
  let melhor: SugestaoRede | null = null;
  for (const r of Array.from(ultimoPorRede.values())) {
    const unitario = Math.round(r.priceCents / r.quantity);
    if (!melhor || unitario < melhor.precoUnitarioCentavos) {
      melhor = { rede: r.market, precoUnitarioCentavos: unitario, quando: r.quando };
    }
  }
  return melhor;
}

export interface ItemParaTexto {
  product: string;
  quantity: number;
  unit: string;
  aisle: string;
  targetMarket: string | null;
  priceCents: number | null;
  collected: boolean;
}

/** Agrupa por rede escolhida; itens sem rede ficam no grupo "Sem rede definida", sempre por último. */
export function agruparPorRede<T extends { targetMarket: string | null }>(itens: T[]): { rede: string; itens: T[] }[] {
  const mapa = new Map<string, T[]>();
  for (const i of itens) {
    const nome = i.targetMarket?.trim() || 'Sem rede definida';
    mapa.set(nome, [...(mapa.get(nome) ?? []), i]);
  }
  return Array.from(mapa.entries())
    .sort(([a], [b]) => {
      if (a === 'Sem rede definida') return 1;
      if (b === 'Sem rede definida') return -1;
      return a.localeCompare(b, 'pt-BR');
    })
    .map(([rede, lista]) => ({ rede, itens: lista }));
}

function qtd(q: number, unit: string): string {
  return `${String(q).replace('.', ',')} ${unit}`;
}

/** Total estimado (centavos) e quantos itens ainda estão sem preço. */
export function totaisDaLista(itens: { quantity: number; priceCents: number | null }[]) {
  let total = 0;
  let semPreco = 0;
  for (const i of itens) {
    if (i.priceCents == null) semPreco++;
    else total += totalDoItemCentavos(i.priceCents, i.quantity);
  }
  return { totalCentavos: total, semPreco };
}

/** Texto simples da lista para colar no WhatsApp. Só o que falta comprar, por corredor. */
export function textoParaCompartilhar(nomeLista: string, itens: ItemParaTexto[]): string {
  const faltam = itens.filter((i) => !i.collected);
  if (faltam.length === 0) return `${nomeLista}: tudo comprado.`;
  const porCorredor = new Map<string, ItemParaTexto[]>();
  for (const i of faltam) porCorredor.set(i.aisle, [...(porCorredor.get(i.aisle) ?? []), i]);
  const partes = [`${nomeLista} (${faltam.length} ${faltam.length === 1 ? 'item' : 'itens'})`];
  porCorredor.forEach((lista, corredor) => {
    partes.push('', corredor);
    for (const i of lista) {
      const rede = i.targetMarket ? ` (${i.targetMarket})` : '';
      partes.push(`- ${i.product}: ${qtd(i.quantity, i.unit)}${rede}`);
    }
  });
  const { totalCentavos, semPreco } = totaisDaLista(faltam);
  if (totalCentavos > 0) {
    partes.push('', `Total estimado: ${formatarCentavos(totalCentavos)}${semPreco ? ` (${semPreco} sem preço)` : ''}`);
  }
  return partes.join('\n');
}

export function urlWhatsapp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}
