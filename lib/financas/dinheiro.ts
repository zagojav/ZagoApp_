// Dinheiro em CENTAVOS inteiros. Nunca float: 0,1 + 0,2 não é 0,3 em ponto
// flutuante, e finanças erradas em um centavo destroem a confiança no app.

/** Maior valor aceito em um lançamento: R$ 999.999.999,99. */
export const MAX_CENTAVOS = 99_999_999_999;

/** Resultado de ler o que a pessoa digitou. `null` = não entendi. */
export function parseCentavos(entrada: string): number | null {
  if (typeof entrada !== 'string') return null;
  let t = entrada.replace(/R\$/gi, '').replace(/\s| /g, '');
  if (!t) return null;
  let negativo = false;
  if (t.startsWith('-') || t.startsWith('−')) {
    negativo = true;
    t = t.slice(1);
  }
  if (!t || !/^[0-9.,]+$/.test(t)) return null;

  let inteiro: string;
  let fracao = '';
  const ultimaVirgula = t.lastIndexOf(',');
  if (ultimaVirgula >= 0) {
    // Com vírgula: ela é o separador decimal e os pontos são milhares.
    inteiro = t.slice(0, ultimaVirgula);
    fracao = t.slice(ultimaVirgula + 1);
    if (fracao.includes('.') || fracao.length > 2) return null;
    if (!milharesValidos(inteiro)) return null;
    inteiro = inteiro.replace(/\./g, '');
  } else if (t.includes('.')) {
    const partes = t.split('.');
    const ultima = partes[partes.length - 1];
    // "12.5" e "12.50" (um ponto, 1 ou 2 casas) = decimal; "1.234" = milhar.
    if (partes.length === 2 && ultima.length <= 2 && partes[0].length > 0) {
      inteiro = partes[0];
      fracao = ultima;
    } else {
      if (!milharesValidos(t)) return null;
      inteiro = t.replace(/\./g, '');
    }
  } else {
    inteiro = t;
  }
  if (inteiro === '') inteiro = '0';
  if (!/^[0-9]+$/.test(inteiro) || (fracao && !/^[0-9]+$/.test(fracao))) return null;
  if (inteiro.length > 11) return null;
  const centavos = parseInt(inteiro, 10) * 100 + parseInt((fracao + '00').slice(0, 2), 10);
  if (centavos > MAX_CENTAVOS) return null;
  return negativo ? -centavos : centavos;
}

function milharesValidos(s: string): boolean {
  if (!s.includes('.')) return /^[0-9]*$/.test(s);
  return /^[0-9]{1,3}(\.[0-9]{3})+$/.test(s);
}

/** Teclado de máscara: acumula dígitos e devolve os centavos ("1290" -> 1290). */
export function centavosDosDigitos(digitos: string): number {
  const limpo = digitos.replace(/\D/g, '').replace(/^0+/, '').slice(0, 11);
  return limpo ? parseInt(limpo, 10) : 0;
}

/** Digita uma tecla no teclado numérico. */
export function digitar(digitos: string, tecla: string): string {
  if (tecla === 'apagar') return digitos.slice(0, -1);
  if (tecla === 'limpar') return '';
  if (!/^[0-9]+$/.test(tecla)) return digitos;
  const novo = (digitos + tecla).replace(/^0+/, '');
  return novo.length > 11 ? digitos : novo;
}

/** Centavos -> dígitos (para abrir o teclado já com o valor de uma edição). */
export function digitosDosCentavos(centavos: number): string {
  return centavos > 0 ? String(Math.round(centavos)) : '';
}

let intlOk: boolean | null = null;

function intlFunciona(): boolean {
  if (intlOk !== null) return intlOk;
  try {
    const amostra = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
      .format(1234.56)
      .replace(/ /g, ' ');
    intlOk = amostra === 'R$ 1.234,56';
  } catch {
    intlOk = false;
  }
  return intlOk;
}

/** Só para teste: força o caminho manual (ou volta a detectar). */
export function _forcarFormatacaoManual(manual: boolean): void {
  intlOk = manual ? false : null;
}

function formatarManual(centavosAbs: number): string {
  const reais = Math.floor(centavosAbs / 100);
  const cents = centavosAbs % 100;
  const milhares = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `R$ ${milhares},${String(cents).padStart(2, '0')}`;
}

/** "R$ 1.234,56". Negativo sai como "−R$ 1.234,56". */
export function formatarBRL(centavos: number): string {
  const n = Math.round(Number.isFinite(centavos) ? centavos : 0);
  const abs = Math.abs(n);
  let texto: string;
  if (intlFunciona()) {
    try {
      texto = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
        .format(abs / 100)
        .replace(/ /g, ' ');
    } catch {
      texto = formatarManual(abs);
    }
  } else {
    texto = formatarManual(abs);
  }
  return n < 0 ? `−${texto}` : texto;
}

/** Valor com sinal explícito: "+R$ 10,00" / "−R$ 10,00". */
export function formatarComSinal(centavos: number, tipo: 'receita' | 'despesa'): string {
  const abs = formatarBRL(Math.abs(centavos));
  return tipo === 'receita' ? `+${abs}` : `−${abs}`;
}

/** Sem o "R$", para campos de digitação: "1.234,56". */
export function formatarNumero(centavos: number): string {
  return formatarBRL(Math.abs(centavos)).replace('R$ ', '');
}

/** Versão curta para eixos de gráfico: "R$ 1,2 mil". */
export function formatarCompacto(centavos: number): string {
  const abs = Math.abs(Math.round(centavos)) / 100;
  const sinal = centavos < 0 ? '−' : '';
  if (abs >= 1_000_000) return `${sinal}R$ ${trocarPonto((abs / 1_000_000).toFixed(1))} mi`;
  if (abs >= 1000) return `${sinal}R$ ${trocarPonto((abs / 1000).toFixed(abs >= 10_000 ? 0 : 1))} mil`;
  return `${sinal}R$ ${Math.round(abs)}`;
}

function trocarPonto(s: string): string {
  return s.replace(/\.0$/, '').replace('.', ',');
}

/** Divide `total` em `n` parcelas; o resto vai na ÚLTIMA (10000 em 3 = 3333, 3333, 3334). */
export function dividirParcelas(total: number, n: number): number[] {
  if (!Number.isInteger(total) || total < 0) throw new Error('Total inválido');
  if (!Number.isInteger(n) || n < 1) throw new Error('Número de parcelas inválido');
  const base = Math.floor(total / n);
  const lista = new Array<number>(n).fill(base);
  lista[n - 1] = total - base * (n - 1);
  return lista;
}

/** Percentual inteiro (0 a ...). Sem dividir por zero. */
export function percentual(parte: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.round((parte / total) * 100);
}

/** `centavos` x `pct`% arredondado ao centavo. */
export function aplicarPercentual(centavos: number, pct: number): number {
  return Math.round((centavos * pct) / 100);
}

export function somar(valores: number[]): number {
  let s = 0;
  for (const v of valores) s += v;
  return s;
}
