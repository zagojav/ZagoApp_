// Contraste de cor (WCAG 2.1). Usado para escolher, entre tokens que JÁ
// existem na paleta, qual fica legível sobre um fundo. As paletas não mudam:
// só se troca qual token vai em cima de qual fundo.

export const MINIMO_AA = 4.5;

type Rgb = [number, number, number];

/** Aceita #RRGGBB e rgba(r, g, b, a). Cor translúcida é misturada sobre `base`. */
export function paraRgb(cor: string, base: string = '#FFFFFF'): Rgb {
  if (cor.startsWith('#')) {
    const hex = cor.length === 4 ? '#' + [1, 2, 3].map((i) => cor[i] + cor[i]).join('') : cor;
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
  }
  const partes = (cor.match(/[\d.]+/g) ?? []).map(Number);
  const [r = 0, g = 0, b = 0] = partes;
  const alfa = partes[3] ?? 1;
  if (alfa >= 1) return [r, g, b];
  const fundo = paraRgb(base);
  return [r, g, b].map((c, i) => c * alfa + fundo[i] * (1 - alfa)) as Rgb;
}

/** Cor translúcida já misturada sobre o fundo, em #rrggbb. */
export function blend(cor: string, fundo: string): string {
  return '#' + paraRgb(cor, fundo).map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');
}

function luminancia([r, g, b]: Rgb): number {
  const canal = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

/** Razão de contraste entre texto e fundo (1 a 21). `base` é o que fica atrás de um fundo translúcido. */
export function contraste(texto: string, fundo: string, base: string = '#FFFFFF'): number {
  const rgbFundo = paraRgb(fundo, base);
  const fundoHex = '#' + rgbFundo.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');
  const [a, b] = [luminancia(paraRgb(texto, fundoHex)), luminancia(rgbFundo)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

/**
 * Devolve o primeiro candidato que passa AA sobre o fundo; se nenhum passar,
 * o de maior contraste. A ordem dos candidatos é a preferência visual: o
 * primeiro é o token "original", os seguintes são os substitutos da paleta.
 */
export function legivel(fundo: string, candidatos: string[], base?: string): string {
  let melhor = candidatos[0];
  let melhorRazao = 0;
  for (const cor of candidatos) {
    const razao = contraste(cor, fundo, base);
    if (razao >= MINIMO_AA) return cor;
    if (razao > melhorRazao) {
      melhor = cor;
      melhorRazao = razao;
    }
  }
  return melhor;
}

/**
 * Para fundos de cor média (ex: o rosa #E83E8C da Emanuella) nenhum texto
 * da paleta, nem branco nem escuro, chega a 4.5:1. Nesses casos troca-se o
 * FUNDO pelo próximo token da mesma paleta (o tom mais fechado da cor).
 * Devolve o primeiro par (fundo, texto) que passa AA, testando os fundos na
 * ordem dada; se nada passar, o primeiro fundo com o melhor texto.
 */
export function parLegivel(fundos: string[], textos: string[], base?: string): { fundo: string; texto: string } {
  for (const fundo of fundos) {
    const texto = legivel(fundo, textos, base);
    if (contraste(texto, fundo, base) >= MINIMO_AA) return { fundo, texto };
  }
  return { fundo: fundos[0], texto: legivel(fundos[0], textos, base) };
}
