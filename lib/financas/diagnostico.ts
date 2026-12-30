// Dados puros (sem React nem react-native) do que a tela Diagnóstico grava e
// apaga em cada coleção, para o teste de regras importar junto sem puxar a UI.
import type { NomeColecao } from '@/services/financas/repositorio';

/** Documento reservado para os testes de gravação: nenhum código do app gera este id. */
export const ID_DIAGNOSTICO = '_diagnostico';

export interface ItemGravacao {
  id: NomeColecao;
  rotulo: string;
  docId: string;
  dados: Record<string, unknown>;
}

export const GRAVACOES: ItemGravacao[] = [
  { id: 'contas', rotulo: 'Contas', docId: ID_DIAGNOSTICO, dados: { nome: 'Diagnóstico (apaga sozinho)', saldoCentavos: 0, arquivada: true } },
  { id: 'categorias', rotulo: 'Categorias', docId: ID_DIAGNOSTICO, dados: { nome: 'Diagnóstico (apaga sozinho)', icone: '🔧', usos: 0, arquivada: true } },
  { id: 'resumos', rotulo: 'Resumo do mês', docId: '0000-00', dados: { entrou: 0, saiu: 0, aReceber: 0, aPagar: 0, porCategoria: {} } },
  { id: 'orcamentos', rotulo: 'Orçamentos', docId: ID_DIAGNOSTICO, dados: { categoriaId: ID_DIAGNOSTICO, limiteCentavos: 0 } },
  { id: 'metas', rotulo: 'Metas', docId: ID_DIAGNOSTICO, dados: { nome: 'Diagnóstico (apaga sozinho)', alvoCentavos: 0, guardadoCentavos: 0, aportes: [] } },
  { id: 'dividas', rotulo: 'Dívidas', docId: ID_DIAGNOSTICO, dados: { nome: 'Diagnóstico (apaga sozinho)', saldoCentavos: 0, minimoCentavos: 0 } },
  { id: 'recorrencias', rotulo: 'Repetições', docId: ID_DIAGNOSTICO, dados: { descricao: 'Diagnóstico (apaga sozinho)', valorCentavos: 0, ativa: false } },
  { id: 'transacoes', rotulo: 'Lançamentos', docId: ID_DIAGNOSTICO, dados: { tipo: 'despesa', valorCentavos: 1, data: '2000-01-01', descricao: 'Diagnóstico (apaga sozinho)', pago: true } },
];
