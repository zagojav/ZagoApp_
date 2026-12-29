// Datas no fuso de Brasília (America/Sao_Paulo), em funções puras.
//
// O Brasil não tem horário de verão desde 2019, então o fuso é sempre UTC-3.
// Fazer a conta na mão (em vez de depender de Intl com timeZone, que varia
// entre o Hermes do Android e o Safari) deixa o resultado igual em todo
// aparelho e fácil de testar, inclusive na virada do dia.

export interface DataBR {
  dia: number;
  mes: number; // 1 a 12
  ano: number;
  /** 0 = domingo ... 6 = sábado. */
  diaSemana: number;
  /** 'DD/MM/YYYY', o mesmo formato usado nos afazeres e no calendário. */
  chave: string;
}

const DESLOCAMENTO_MS = -3 * 60 * 60 * 1000;

const doisDigitos = (n: number) => String(n).padStart(2, '0');

function montar(ano: number, mes: number, dia: number): DataBR {
  return {
    dia,
    mes,
    ano,
    diaSemana: new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay(),
    chave: `${doisDigitos(dia)}/${doisDigitos(mes)}/${ano}`,
  };
}

/** A data de hoje em Brasília, não importa o fuso do aparelho. */
export function hojeEmSaoPaulo(agora: Date = new Date()): DataBR {
  const d = new Date(agora.getTime() + DESLOCAMENTO_MS);
  return montar(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Número que ordena as datas (20261229). Compara dia sem se preocupar com hora. */
export function ordemDaData(d: Pick<DataBR, 'dia' | 'mes' | 'ano'>): number {
  return d.ano * 10000 + d.mes * 100 + d.dia;
}

function valida(ano: number, mes: number, dia: number): boolean {
  if (mes < 1 || mes > 12 || dia < 1 || ano < 1900 || ano > 2200) return false;
  const teste = new Date(Date.UTC(ano, mes - 1, dia));
  return teste.getUTCMonth() === mes - 1 && teste.getUTCDate() === dia;
}

/**
 * Lê as datas digitadas à mão nos lembretes e nas anotações: "07/09",
 * "7/9/2026", "07/09/26", também com "-" ou "." no lugar da barra. Sem ano,
 * vale o ano de `hoje`. Qualquer outra coisa ("semana que vem") devolve null:
 * o painel não inventa data.
 */
export function interpretarDataLivre(texto: string | null | undefined, hoje: DataBR): DataBR | null {
  if (!texto) return null;
  const m = texto.trim().match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/);
  if (!m) return null;
  const dia = parseInt(m[1], 10);
  const mes = parseInt(m[2], 10);
  let ano = hoje.ano;
  if (m[3]) {
    ano = parseInt(m[3], 10);
    if (m[3].length === 2) ano += 2000;
  }
  return valida(ano, mes, dia) ? montar(ano, mes, dia) : null;
}

/** 'DD/MM/YYYY' em DataBR, ou null se não for uma data real. */
export function dataDeChave(chave: string | null | undefined): DataBR | null {
  if (!chave) return null;
  const m = chave.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [dia, mes, ano] = [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
  return valida(ano, mes, dia) ? montar(ano, mes, dia) : null;
}
