// Exportação dos dados: CSV (planilha) e JSON (cópia completa).
import { formatarDataBR } from './datas';
import { formatarNumero } from './dinheiro';
import type { Categoria, Conta, Transacao } from './tipos';

/**
 * Planilha interpreta célula que começa com = + - @ como FÓRMULA. Quem
 * controla a descrição de um lançamento poderia plantar uma fórmula; por isso
 * essas células ganham um apóstrofo na frente.
 */
export function neutralizarCelula(valor: string): string {
  return /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor;
}

function escaparCSV(valor: string): string {
  return /[";\n\r]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor;
}

export function linhaCSV(celulas: string[]): string {
  return celulas.map((c) => escaparCSV(neutralizarCelula(c))).join(';');
}

const ROTULO_TIPO: Record<Transacao['tipo'], string> = { despesa: 'Despesa', receita: 'Receita', transferencia: 'Transferência' };

/** CSV com ";" (padrão do Excel em português) e BOM para os acentos abrirem certo. */
export function transacoesParaCSV(txs: Transacao[], categorias: Categoria[], contas: Conta[]): string {
  const cat = new Map(categorias.map((c) => [c.id, c.nome]));
  const con = new Map(contas.map((c) => [c.id, c.nome]));
  const linhas = [linhaCSV(['Data', 'Tipo', 'Descrição', 'Categoria', 'Conta', 'Valor', 'Situação'])];
  for (const t of [...txs].sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0))) {
    const descricao = t.parcelaNumero ? `${t.descricao} (${t.parcelaNumero}/${t.parcelaTotal})` : t.descricao;
    linhas.push(
      linhaCSV([
        formatarDataBR(t.data),
        ROTULO_TIPO[t.tipo],
        descricao,
        t.categoriaId ? (cat.get(t.categoriaId) ?? '') : '',
        t.contaId ? (con.get(t.contaId) ?? '') : '',
        // Sempre positivo: o sinal está na coluna Tipo. Assim nenhuma célula de valor começa com "-".
        formatarNumero(t.valorCentavos),
        t.pago ? 'Pago' : 'Em aberto',
      ])
    );
  }
  return '﻿' + linhas.join('\r\n');
}

export interface DadosParaExportar {
  versao: 1;
  exportadoEm: string;
  contas: Conta[];
  categorias: Categoria[];
  transacoes: Transacao[];
  [extra: string]: unknown;
}

export function montarJSON(dados: Omit<DadosParaExportar, 'versao' | 'exportadoEm'>, agora: Date = new Date()): string {
  return JSON.stringify({ versao: 1, exportadoEm: agora.toISOString(), ...dados }, null, 2);
}
