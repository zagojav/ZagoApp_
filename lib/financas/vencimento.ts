// Selos de vencimento das contas a pagar e a receber.
import { diferencaDias, formatarDiaMes, type DataISO } from './datas';

export interface SeloVencimento {
  texto: string;
  tom: 'despesa' | 'aviso' | 'neutro';
  /** Ordem de urgência: menor = mais urgente. */
  urgencia: number;
}

export function seloDeVencimento(data: DataISO, hoje: DataISO, receber = false): SeloVencimento {
  const dias = diferencaDias(hoje, data);
  const verbo = receber ? 'Recebe' : 'Vence';
  if (dias < 0) {
    const n = -dias;
    return { texto: `Atrasada há ${n} ${n === 1 ? 'dia' : 'dias'}`, tom: 'despesa', urgencia: dias };
  }
  if (dias === 0) return { texto: `${verbo} hoje`, tom: 'aviso', urgencia: 0 };
  if (dias <= 3) return { texto: `${verbo} em ${dias} ${dias === 1 ? 'dia' : 'dias'}`, tom: 'aviso', urgencia: dias };
  return { texto: `${verbo} dia ${formatarDiaMes(data)}`, tom: 'neutro', urgencia: dias };
}
