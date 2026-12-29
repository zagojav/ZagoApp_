// Textos dos métodos de planejamento (2 linhas cada) e o exemplo com a renda da pessoa.
import { dividir503020, pagueSePrimeiro } from './calculos';
import { aplicarPercentual, formatarBRL } from './dinheiro';
import type { MetodoPlanejamento } from './tipos';

export interface DescricaoMetodo {
  id: MetodoPlanejamento;
  nome: string;
  /** Duas linhas, sem jargão. */
  explicacao: string;
  termo: '50-30-20' | 'envelopes' | 'pague-se-primeiro' | 'base-zero';
}

export const METODOS: DescricaoMetodo[] = [
  {
    id: '50-30-20',
    nome: 'Regra 50/30/20',
    explicacao: 'Metade da renda vai para o essencial, 30% para o que você quer e 20% para guardar. Simples e sem planilha.',
    termo: '50-30-20',
  },
  {
    id: 'envelopes',
    nome: 'Envelopes por categoria',
    explicacao: 'Cada categoria ganha um limite do mês, como um envelope. Acabou o envelope, pare de gastar ali.',
    termo: 'envelopes',
  },
  {
    id: 'pague-se-primeiro',
    nome: 'Pague-se primeiro',
    explicacao: 'Assim que o dinheiro entra, você separa uma parte para guardar. O resto é o que dá para gastar.',
    termo: 'pague-se-primeiro',
  },
  {
    id: 'base-zero',
    nome: 'Base zero',
    explicacao: 'Cada real da renda ganha um destino antes do mês começar. No fim, o que entrou menos o planejado dá zero.',
    termo: 'base-zero',
  },
];

/** Exemplo numérico usando a renda da própria pessoa. */
export function exemploDoMetodo(metodo: MetodoPlanejamento, rendaCentavos: number, paguePct = 10): string {
  if (rendaCentavos <= 0) return 'Informe sua renda mensal para ver um exemplo.';
  const r = formatarBRL(rendaCentavos);
  switch (metodo) {
    case '50-30-20': {
      const d = dividir503020(rendaCentavos);
      return `Com ${r}: ${formatarBRL(d.necessidadesCentavos)} para o essencial, ${formatarBRL(d.desejosCentavos)} para o que você quer e ${formatarBRL(d.guardarCentavos)} para guardar.`;
    }
    case 'envelopes':
      return `Com ${r}: você reparte ${formatarBRL(aplicarPercentual(rendaCentavos, 90))} entre as categorias e deixa ${formatarBRL(rendaCentavos - aplicarPercentual(rendaCentavos, 90))} de folga.`;
    case 'pague-se-primeiro': {
      const p = pagueSePrimeiro(rendaCentavos, paguePct);
      return `Com ${r}: separa ${formatarBRL(p.guardarCentavos)} (${paguePct}%) para guardar e gasta até ${formatarBRL(p.restanteCentavos)}.`;
    }
    case 'base-zero':
      return `Com ${r}: os ${r} inteiros são divididos entre as categorias. Sobra para destinar: ${formatarBRL(0)}.`;
  }
}
