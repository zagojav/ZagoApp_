// Datas como texto "AAAA-MM-DD" (e meses "AAAA-MM") no fuso de São Paulo.
// Texto ordena certo, não sofre com fuso na hora de gravar e não vira "ontem"
// quando o celular está em outro lugar.

export type DataISO = string; // AAAA-MM-DD
export type MesISO = string; // AAAA-MM

const FUSO = 'America/Sao_Paulo';
// Desde 2019 o Brasil não tem horário de verão: o fuso de São Paulo é UTC-3 fixo.
const DESLOCAMENTO_FIXO_MS = -3 * 3600 * 1000;

const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const dois = (n: number) => String(n).padStart(2, '0');

/** Data de hoje em São Paulo. `agora` existe para os testes. */
export function hojeSP(agora: Date = new Date()): DataISO {
  try {
    const texto = new Intl.DateTimeFormat('en-CA', {
      timeZone: FUSO,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(agora);
    if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  } catch {
    // Intl sem suporte a fuso: cai no cálculo fixo abaixo.
  }
  return hojeSemIntl(agora);
}

/** Caminho sem Intl (UTC-3 fixo). Exposto para teste. */
export function hojeSemIntl(agora: Date): DataISO {
  return new Date(agora.getTime() + DESLOCAMENTO_FIXO_MS).toISOString().slice(0, 10);
}

export function ontemSP(agora: Date = new Date()): DataISO {
  return adicionarDias(hojeSP(agora), -1);
}

/** [ano, mês, dia] */
export function partes(data: DataISO): [number, number, number] {
  return [parseInt(data.slice(0, 4), 10), parseInt(data.slice(5, 7), 10), parseInt(data.slice(8, 10), 10)];
}

export function dataValida(s: string): boolean {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [a, m, d] = partes(s);
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= diasNoMes(`${String(a).padStart(4, '0')}-${dois(m)}`);
}

export function montar(ano: number, mes: number, dia: number): DataISO {
  return `${String(ano).padStart(4, '0')}-${dois(mes)}-${dois(dia)}`;
}

export function mesDe(data: DataISO): MesISO {
  return data.slice(0, 7);
}

export function diaDe(data: DataISO): number {
  return parseInt(data.slice(8, 10), 10);
}

export function diasNoMes(mes: MesISO): number {
  const a = parseInt(mes.slice(0, 4), 10);
  const m = parseInt(mes.slice(5, 7), 10);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

export function primeiroDiaDoMes(mes: MesISO): DataISO {
  return `${mes}-01`;
}

export function ultimoDiaDoMes(mes: MesISO): DataISO {
  return `${mes}-${dois(diasNoMes(mes))}`;
}

/** Soma `n` dias (pode ser negativo), atravessando mês e ano. */
export function adicionarDias(data: DataISO, n: number): DataISO {
  const [a, m, d] = partes(data);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

export function adicionarMesesAoMes(mes: MesISO, n: number): MesISO {
  const a = parseInt(mes.slice(0, 4), 10);
  const m = parseInt(mes.slice(5, 7), 10) - 1 + n;
  const ano = a + Math.floor(m / 12);
  const resto = ((m % 12) + 12) % 12;
  return `${String(ano).padStart(4, '0')}-${dois(resto + 1)}`;
}

export const mesAnterior = (mes: MesISO): MesISO => adicionarMesesAoMes(mes, -1);
export const proximoMes = (mes: MesISO): MesISO => adicionarMesesAoMes(mes, 1);

/** Soma meses mantendo o dia; 31/01 + 1 mês = 28/02 (ou 29). */
export function adicionarMeses(data: DataISO, n: number): DataISO {
  const mes = adicionarMesesAoMes(mesDe(data), n);
  return `${mes}-${dois(Math.min(diaDe(data), diasNoMes(mes)))}`;
}

/** Dias restantes no mês contando HOJE (dia 29 de um mês de 30 dias = 2). */
export function diasRestantesNoMes(hoje: DataISO): number {
  return diasNoMes(mesDe(hoje)) - diaDe(hoje) + 1;
}

/** b - a em dias. */
export function diferencaDias(a: DataISO, b: DataISO): number {
  const [aa, am, ad] = partes(a);
  const [ba, bm, bd] = partes(b);
  return Math.round((Date.UTC(ba, bm - 1, bd) - Date.UTC(aa, am - 1, ad)) / 86_400_000);
}

export function diaDaSemana(data: DataISO): number {
  const [a, m, d] = partes(data);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

/** Meses de `inicio` até `fim`, inclusive. */
export function mesesEntre(inicio: MesISO, fim: MesISO): MesISO[] {
  const lista: MesISO[] = [];
  let atual = inicio;
  while (atual <= fim && lista.length < 600) {
    lista.push(atual);
    atual = proximoMes(atual);
  }
  return lista;
}

/** Os `n` meses que terminam em `fim`, do mais antigo ao mais novo. */
export function ultimosMeses(fim: MesISO, n: number): MesISO[] {
  return Array.from({ length: n }, (_, i) => adicionarMesesAoMes(fim, i - (n - 1)));
}

/** "dezembro de 2026" */
export function nomeDoMes(mes: MesISO): string {
  return `${MESES[parseInt(mes.slice(5, 7), 10) - 1]} de ${mes.slice(0, 4)}`;
}

/** "dez/26" */
export function mesCurto(mes: MesISO): string {
  return `${MESES_CURTOS[parseInt(mes.slice(5, 7), 10) - 1]}/${mes.slice(2, 4)}`;
}

/** "dez" */
export function mesAbreviado(mes: MesISO): string {
  return MESES_CURTOS[parseInt(mes.slice(5, 7), 10) - 1];
}

/** "29/12/2026" */
export function formatarDataBR(data: DataISO): string {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`;
}

/** "29/12" */
export function formatarDiaMes(data: DataISO): string {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

/** Título de grupo do extrato: "Hoje", "Ontem" ou "seg, 28 dez". */
export function rotuloDoDia(data: DataISO, hoje: DataISO): string {
  if (data === hoje) return 'Hoje';
  if (data === adicionarDias(hoje, -1)) return 'Ontem';
  if (data === adicionarDias(hoje, 1)) return 'Amanhã';
  return `${DIAS_SEMANA[diaDaSemana(data)]}, ${diaDe(data)} ${MESES_CURTOS[parseInt(data.slice(5, 7), 10) - 1]}`;
}

/** Mais de um ano para frente ou para trás: vale perguntar se não foi engano. */
export function dataMuitoDistante(data: DataISO, hoje: DataISO): boolean {
  return Math.abs(diferencaDias(hoje, data)) > 365;
}
