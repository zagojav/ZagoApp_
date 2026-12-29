// Dinheiro sempre em CENTAVOS inteiros. Nunca usamos float para somar ou
// guardar preço: 0.1 + 0.2 não dá 0.3, e uma lista de mercado soma muitas vezes.

/** Teto de sanidade por item: R$ 1.000.000,00. */
export const PRECO_MAXIMO_CENTAVOS = 100_000_000;

function gruposDeMilharValidos(texto: string, separador: string): boolean {
  const grupos = texto.split(separador);
  if (grupos.length < 2) return true;
  if (grupos[0].length < 1 || grupos[0].length > 3) return false;
  return grupos.slice(1).every((g) => g.length === 3);
}

/**
 * Converte texto de preço em centavos inteiros. Aceita "12,90", "12.90",
 * "R$ 1.234,56", "1.234", espaços e "12". Devolve null se vazio e
 * undefined se inválido (negativo, letras, "1,234" ambíguo, etc.).
 */
export function parsePrecoCentavos(bruto: string): number | null | undefined {
  const texto = bruto.replace(/R\$/gi, '').replace(/[\s ]/g, '');
  if (texto === '') return null;
  if (!/^[0-9.,]+$/.test(texto)) return undefined;

  const ultimoPonto = texto.lastIndexOf('.');
  const ultimaVirgula = texto.lastIndexOf(',');
  let inteiro: string;
  let fracao = '';

  if (ultimoPonto >= 0 && ultimaVirgula >= 0) {
    // Os dois aparecem: o que vem por último é o decimal, o outro é milhar.
    const posDecimal = Math.max(ultimoPonto, ultimaVirgula);
    const milhar = ultimoPonto > ultimaVirgula ? ',' : '.';
    const decimal = ultimoPonto > ultimaVirgula ? '.' : ',';
    const parteInteira = texto.slice(0, posDecimal);
    if (parteInteira.includes(decimal)) return undefined;
    fracao = texto.slice(posDecimal + 1);
    if (fracao.length === 0 || fracao.length > 2) return undefined;
    if (!gruposDeMilharValidos(parteInteira, milhar)) return undefined;
    inteiro = parteInteira.split(milhar).join('');
  } else if (ultimaVirgula >= 0) {
    // Só vírgula: precisa ser decimal (1 ou 2 casas) e aparecer uma vez.
    if (texto.indexOf(',') !== ultimaVirgula) return undefined;
    inteiro = texto.slice(0, ultimaVirgula);
    fracao = texto.slice(ultimaVirgula + 1);
    if (fracao.length === 0 || fracao.length > 2) return undefined;
  } else if (ultimoPonto >= 0) {
    const grupos = texto.split('.');
    const depois = grupos[grupos.length - 1];
    if (grupos.length === 2 && depois.length >= 1 && depois.length <= 2) {
      inteiro = grupos[0];
      fracao = depois;
    } else if (gruposDeMilharValidos(texto, '.')) {
      // "1.234" ou "1.234.567": ponto como separador de milhar.
      inteiro = grupos.join('');
    } else {
      return undefined;
    }
  } else {
    inteiro = texto;
  }

  if (inteiro === '') inteiro = '0';
  if (!/^[0-9]+$/.test(inteiro) || (fracao !== '' && !/^[0-9]+$/.test(fracao))) return undefined;
  const centavos = Number(inteiro) * 100 + Number(fracao.padEnd(2, '0'));
  if (!Number.isSafeInteger(centavos) || centavos > PRECO_MAXIMO_CENTAVOS) return undefined;
  return centavos;
}

/** 1290 -> "R$ 12,90" (milhar com ponto, sem Intl para funcionar em todo lugar). */
export function formatarCentavos(centavos: number): string {
  const sinal = centavos < 0 ? '-' : '';
  const abs = Math.abs(Math.round(centavos));
  const reais = Math.floor(abs / 100);
  const cents = String(abs % 100).padStart(2, '0');
  const comMilhar = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sinal}R$ ${comMilhar},${cents}`;
}

/** 1290 -> "12,90" (formato do CSV, sem símbolo). */
export function centavosParaTexto(centavos: number): string {
  return formatarCentavos(centavos).replace('R$ ', '');
}

/** Total de um item: preço unitário em centavos vezes a quantidade, arredondado. */
export function totalDoItemCentavos(precoCentavos: number | null | undefined, quantidade: number): number {
  if (precoCentavos == null) return 0;
  return Math.round(precoCentavos * quantidade);
}
