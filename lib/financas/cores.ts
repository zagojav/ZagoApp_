// Utilitários de cor: contraste WCAG e ajuste de luminosidade. Puro, sem React.

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export function hexParaRgb(hex: string): RGB {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`Cor inválida: ${hex}`);
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

export function rgbParaHex({ r, g, b }: RGB): string {
  const p = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${p(r)}${p(g)}${p(b)}`.toUpperCase();
}

function canal(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function luminancia(hex: string): number {
  const { r, g, b } = hexParaRgb(hex);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

/** Razão de contraste WCAG (1 a 21). */
export function contraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  const [claro, escuro] = la >= lb ? [la, lb] : [lb, la];
  return (claro + 0.05) / (escuro + 0.05);
}

export function eEscura(hex: string): boolean {
  return luminancia(hex) < 0.4;
}

/** Mistura `a` com `b` (t=0 devolve a, t=1 devolve b). */
export function misturar(a: string, b: string, t: number): string {
  const x = hexParaRgb(a);
  const y = hexParaRgb(b);
  return rgbParaHex({ r: x.r + (y.r - x.r) * t, g: x.g + (y.g - x.g) * t, b: x.b + (y.b - x.b) * t });
}

export interface HSL {
  h: number;
  s: number;
  l: number;
}

export function rgbParaHsl({ r, g, b }: RGB): HSL {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rr) h = (gg - bb) / d + (gg < bb ? 6 : 0);
  else if (max === gg) h = (bb - rr) / d + 2;
  else h = (rr - gg) / d + 4;
  return { h: h * 60, s, l };
}

export function hslParaHex({ h, s, l }: HSL): string {
  const hh = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbParaHex({ r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 });
}

/**
 * Procura a luminosidade mais próxima do tom desejado que ainda passa no
 * contraste `minimo` contra TODAS as superfícies. Em fundo claro escurece, em
 * fundo escuro clareia.
 */
export function ajustarParaContraste(hsl: HSL, superficies: string[], minimo: number): string {
  const fundoEscuro = superficies.every(eEscura);
  const passo = fundoEscuro ? 0.01 : -0.01;
  let l = hsl.l;
  for (let i = 0; i < 100; i++) {
    const cor = hslParaHex({ ...hsl, l });
    if (superficies.every((s) => contraste(cor, s) >= minimo)) return cor;
    l = Math.min(1, Math.max(0, l + passo));
  }
  // Último recurso: a cor de maior contraste possível (branco ou preto).
  const alvo = fundoEscuro ? '#FFFFFF' : '#000000';
  return alvo;
}
