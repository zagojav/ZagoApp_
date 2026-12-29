// Fatura de cartão: a compra feita DEPOIS do dia de fechamento cai na fatura
// seguinte. Compra no próprio dia do fechamento ainda entra na fatura que fecha.
import { adicionarMesesAoMes, diasNoMes, mesDe, diaDe, type DataISO, type MesISO } from './datas';

export interface Fatura {
  /** Mês em que a fatura VENCE (como o banco chama: "fatura de fevereiro"). */
  mesFatura: MesISO;
  fechamento: DataISO;
  vencimento: DataISO;
}

const dois = (n: number) => String(n).padStart(2, '0');

function dataNoMes(mes: MesISO, dia: number): DataISO {
  return `${mes}-${dois(Math.min(Math.max(dia, 1), diasNoMes(mes)))}`;
}

export function faturaDaCompra(dataCompra: DataISO, diaFechamento: number, diaVencimento: number): Fatura {
  const mesCompra = mesDe(dataCompra);
  const fechamentoDoMes = Math.min(diaFechamento, diasNoMes(mesCompra));
  // Depois do fechamento, a compra vai para o ciclo do mês seguinte.
  const mesFechamento = diaDe(dataCompra) > fechamentoDoMes ? adicionarMesesAoMes(mesCompra, 1) : mesCompra;
  // Vence no mesmo mês do fechamento se o vencimento vem depois dele no calendário;
  // senão (ex.: fecha dia 25, vence dia 5) vence no mês seguinte.
  const mesVencimento = diaVencimento > diaFechamento ? mesFechamento : adicionarMesesAoMes(mesFechamento, 1);
  return {
    mesFatura: mesVencimento,
    fechamento: dataNoMes(mesFechamento, diaFechamento),
    vencimento: dataNoMes(mesVencimento, diaVencimento),
  };
}
