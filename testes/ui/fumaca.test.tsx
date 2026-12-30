// Teste de fumaça das telas de Finanças: renderiza no servidor (react-native-web)
// com dados de mentira e confere que nada quebra e que o texto principal aparece.
// Não substitui testar no aparelho; pega erro de digitação, import e hooks.
import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { PROFILE_THEMES } from '@/constants/profileTheme';
import { TOKENS_FINANCAS } from '@/constants/financasTokens';
import { categoriasIniciais } from '@/lib/financas/categoriasPadrao';
import { montarLancamentos } from '@/lib/financas/lancamento';
import { CONFIG_PADRAO, type Conta, type Meta, type Divida, type Recorrencia, type Transacao } from '@/lib/financas/tipos';
import { FILTROS_VAZIOS } from '@/lib/financas/extrato';

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
}));
vi.mock('expo-haptics', () => ({ impactAsync: async () => {}, notificationAsync: async () => {}, ImpactFeedbackStyle: { Light: 'light' }, NotificationFeedbackType: { Success: 'success' } }));
vi.mock('@/services/financas/arquivo', () => ({ entregarArquivo: async () => {} }));
// DiagnosticoTela (dentro de MaisTela) chama o repositório de verdade, que inicializa o Firebase;
// no teste de fumaça (sem rede, sem env vars) isso não deve nem ser tentado.
vi.mock('@/services/financas/repositorio', () => ({
  lerConfigUmaVez: async () => undefined,
  lerColecaoUmaVez: async () => [],
  gravarDocumento: async () => {},
  apagarDocumento: async () => {},
  restricaoResumos: () => [],
  restricaoPendentes: () => [],
}));
vi.mock('@/utils/storage', () => ({ salvar: async () => {}, carregar: async () => null }));
vi.mock('react-native-svg', () => {
  const el = (nome: string) => (p: { children?: unknown }) => createElement(nome, null, p.children as never);
  return { default: el('svg'), Svg: el('svg'), Circle: el('circle'), G: el('g'), Path: el('path'), Rect: el('rect'), Line: el('line') };
});

const hoje = '2026-12-29';
const perfil = 'vander' as const;
const categorias = categoriasIniciais();
const conta: Conta = { id: 'carteira', nome: 'Carteira', tipo: 'dinheiro', saldoInicialCentavos: 0, saldoCentavos: 12345, diaFechamento: null, diaVencimento: null, limiteCentavos: null, arquivada: false, criadoEm: 0 };
const cartao: Conta = { ...conta, id: 'nu', nome: 'Nubank', tipo: 'cartao', diaFechamento: 10, diaVencimento: 17 };
let n = 0;
const txs: Transacao[] = [
  ...montarLancamentos({ tipo: 'despesa', valorCentavos: 12990, data: '2026-12-10', descricao: 'Feira', categoriaId: 'mercado', contaId: 'carteira' }, { hoje, conta: null, novoId: () => `a${++n}`, agora: 1 }),
  ...montarLancamentos({ tipo: 'receita', valorCentavos: 500000, data: '2026-12-05', descricao: 'Salário', categoriaId: 'salario', contaId: 'carteira' }, { hoje, conta: null, novoId: () => `a${++n}`, agora: 2 }),
  ...montarLancamentos({ tipo: 'despesa', valorCentavos: 30000, data: '2026-12-31', descricao: 'Luz', categoriaId: 'moradia', contaId: 'carteira' }, { hoje, conta: null, novoId: () => `a${++n}`, agora: 3 }),
];
const meta: Meta = { id: 'm1', nome: 'Viagem', tipo: 'viagem', alvoCentavos: 300000, guardadoCentavos: 100000, prazo: '2027-06-01', criadaEm: '2026-06-01', baseSemanalCentavos: null, aportes: [{ id: 'p1', data: '2026-12-01', valorCentavos: 100000 }] };
const meta52: Meta = { ...meta, id: 'm2', nome: 'Desafio', tipo: 'desafio52', baseSemanalCentavos: 100, alvoCentavos: 137800, guardadoCentavos: 100, aportes: [{ id: 'p2', data: '2026-12-01', valorCentavos: 100, semana: 1 }] };
const divida: Divida = { id: 'd1', nome: 'Cartão', saldoCentavos: 200000, taxaMensalPct: 12, minimoCentavos: 30000 };
const rec: Recorrencia = { id: 'r1', tipo: 'despesa', valorCentavos: 120000, descricao: 'Aluguel', categoriaId: 'moradia', contaId: 'carteira', dia: 5, ativa: true, ultimoMes: '2026-12', inicioMes: '2026-10' };

const acao = async () => ({ ok: true as const, valor: undefined });
const falso = {
  perfil,
  tema: PROFILE_THEMES[perfil],
  tk: TOKENS_FINANCAS[perfil],
  hoje,
  carregando: false,
  erro: null,
  config: { ...CONFIG_PADRAO, onboardingFeito: true, rendaMensalCentavos: 500000, metodo: '50-30-20' as const },
  contas: [conta, cartao],
  categorias,
  resumos: {
    '2026-11': { entrou: 500000, saiu: 320000, aReceber: 0, aPagar: 0, porCategoria: { mercado: 120000, moradia: 200000 } },
    '2026-12': { entrou: 500000, saiu: 142990, aReceber: 0, aPagar: 30000, porCategoria: { mercado: 142990, lazer: 1, pets: 2, saude: 3, educacao: 4, transporte: 5, outros: 6, assinaturas: 7 } },
  },
  orcamentos: [{ id: 'mercado', categoriaId: 'mercado', limiteCentavos: 150000 }],
  metas: [meta, meta52],
  dividas: [divida],
  recorrencias: [rec],
  pendentes: [txs[2]],
  mes: '2026-12',
  setMes: () => {},
  oculto: false,
  alternarOculto: () => {},
  filtros: FILTROS_VAZIOS,
  setFiltros: () => {},
  extrato: { itens: txs, cursor: null, fim: true, carregando: false, carregandoMais: false, erro: null },
  visiveis: txs,
  carregarMais: () => {},
  recarregarExtrato: () => {},
  lancar: acao, editar: acao, excluir: acao, restaurar: acao, desfazerCriacao: acao, marcarComoPago: acao,
  duplicadas: () => null,
  salvarConta: acao, arquivarConta: acao, salvarCategoria: acao, arquivarCategoria: acao, salvarOrcamentos: acao, removerOrcamento: acao,
  salvarMeta: acao, aportarNaMeta: acao, removerAporteDaMeta: acao, excluirMeta: acao, salvarDivida: acao, excluirDivida: acao,
  salvarRecorrencia: acao, excluirRecorrencia: acao, alternarRecorrencia: acao, salvarConfig: acao, dispensarAlerta: acao,
  exportarTudo: async () => ({ ok: true as const, valor: txs }), apagarTudo: acao,
  comprasDaFatura: async () => ({ ok: true as const, valor: [] }), gerarRecorrenciasAgora: async () => ({ ok: true as const, valor: 0 }),
};

let atual: typeof falso = falso;
vi.mock('@/context/FinancasContext', () => ({
  useFinancas: () => atual,
  useResumo: () => atual.resumos['2026-12'],
}));
vi.mock('@/components/financas/uiContexto', () => ({
  useUi: () => ({ abrirLancar: () => {}, mostrarAviso: () => {}, abrirOnboarding: () => {} }),
  UiContexto: {},
}));

const render = (el: ReactElement) => renderToString(el);

describe('fumaça das telas', () => {
  it('Resumo mostra "Sobrou no mês", pode gastar por dia, entrou e saiu', async () => {
    const { ResumoTela } = await import('@/components/financas/ResumoTela');
    const html = render(createElement(ResumoTela));
    expect(html).toContain('SOBROU NO MÊS');
    expect(html).toContain('Você pode gastar por dia até o fim do mês');
    expect(html).toContain('ENTROU');
    expect(html).toContain('SAIU');
    expect(html).toContain('Para onde foi o dinheiro');
    expect(html).toContain('R$ 3.570,10'); // 500000 - 142990
  });

  it('Resumo com valores ocultos não vaza números', async () => {
    atual = { ...falso, oculto: true };
    const { ResumoTela } = await import('@/components/financas/ResumoTela');
    const html = render(createElement(ResumoTela));
    expect(html).not.toContain('3.570,10');
    expect(html).toContain('••••');
    atual = falso;
  });

  it('Resumo calcula sozinho quando o resumo salvo não chegou (lançamentos já carregados)', async () => {
    atual = { ...falso, resumos: {} as typeof falso.resumos };
    const { ResumoTela } = await import('@/components/financas/ResumoTela');
    const html = render(createElement(ResumoTela));
    // Nunca zerado tendo lançamento carregado: Salário (receita) entra em ENTROU.
    expect(html).toContain('R$ 5.000,00');
    expect(html).toContain('Calculado a partir dos lançamentos');
    atual = falso;
  });

  it('Resumo carregando mostra esqueleto', async () => {
    atual = { ...falso, carregando: true };
    const { ResumoTela } = await import('@/components/financas/ResumoTela');
    expect(render(createElement(ResumoTela))).toContain('Carregando o resumo');
    atual = falso;
  });

  it('Lançamentos (lista) mostra dia, saldo do dia e linhas', async () => {
    const { LancamentosTela } = await import('@/components/financas/LancamentosTela');
    const html = render(createElement(LancamentosTela));
    expect(html).toContain('Feira');
    expect(html).toContain('Salário');
    expect(html).toContain('Saldo do dia');
    expect(html).toContain('Buscar por descrição');
  });

  it('Lançamentos vazio ensina e oferece ação', async () => {
    atual = { ...falso, visiveis: [], extrato: { ...falso.extrato, itens: [] } };
    const { LancamentosTela } = await import('@/components/financas/LancamentosTela');
    const html = render(createElement(LancamentosTela));
    expect(html).toContain('Nenhum lançamento neste mês');
    expect(html).toContain('Lançar agora');
    atual = falso;
  });

  it('Planilha mostra colunas, total e exportação', async () => {
    const { PlanilhaTela } = await import('@/components/financas/PlanilhaTela');
    const html = render(createElement(PlanilhaTela, { cabecalho: null }));
    for (const c of ['Data', 'Descrição', 'Categoria', 'Conta', 'Valor', 'Total', 'Exportar planilha']) expect(html).toContain(c);
  });

  it('Planejar mostra os 4 métodos com exemplo e o simulador de dívidas', async () => {
    const { PlanejarTela } = await import('@/components/financas/PlanejarTela');
    const html = render(createElement(PlanejarTela));
    for (const c of ['Regra 50/30/20', 'Envelopes por categoria', 'Pague-se primeiro', 'Base zero', 'Bola de neve', 'Avalanche']) expect(html).toContain(c);
    expect(html).toContain('Com R$ 5.000,00');
    expect(html).toContain('Em uso');
  });

  it('Metas mostra progresso', async () => {
    const { MetasTela } = await import('@/components/financas/MetasTela');
    const html = render(createElement(MetasTela));
    expect(html).toContain('Viagem');
    expect(html).toContain('33%');
    expect(html).toContain('Aportar');
  });

  it('Metas vazio sugere a reserva de emergência', async () => {
    atual = { ...falso, metas: [] };
    const { MetasTela } = await import('@/components/financas/MetasTela');
    expect(render(createElement(MetasTela))).toContain('Criar reserva de emergência');
    atual = falso;
  });

  it('Mais mostra o menu', async () => {
    const { MaisTela } = await import('@/components/financas/MaisTela');
    const html = render(createElement(MaisTela));
    for (const c of ['Contas e cartões', 'Categorias', 'Contas a pagar e a receber', 'Repetições', 'Meus dados', 'Preferências']) expect(html).toContain(c);
  });

  it('Lançar: teclado grande, categorias, salvar e dia/valor', async () => {
    const { LancarConteudo } = await import('@/components/financas/LancarModal');
    const html = render(createElement(LancarConteudo, { config: {}, onFechar: () => {} }));
    for (const c of ['Despesa', 'Receita', 'Transferência', 'CATEGORIA', 'Mercado', 'Hoje', 'Ontem', 'Salvar', 'Teclado numérico', 'R$ 0,00']) expect(html).toContain(c);
  });

  it('Lançar editando preenche o valor', async () => {
    const { LancarConteudo } = await import('@/components/financas/LancarModal');
    const html = render(createElement(LancarConteudo, { config: { editando: txs[0] }, onFechar: () => {} }));
    expect(html).toContain('R$ 129,90');
    expect(html).toContain('Editar lançamento');
    expect(html).toContain('Excluir lançamento');
  });

  it('Teclado e gráficos', async () => {
    const { Teclado } = await import('@/components/financas/Teclado');
    expect(render(createElement(Teclado, { onTecla: () => {} }))).toContain('Apagar último dígito');
    const { Rosca, BarrasMensais } = await import('@/components/financas/graficos');
    const fatias = [
      { id: 'a', rotulo: 'Mercado', valor: 3000, cor: '#111111' },
      { id: 'b', rotulo: 'Lazer', valor: 1000, cor: '#222222' },
    ];
    const rosca = render(createElement(Rosca, { fatias, titulo: 'Teste' }));
    expect(rosca).toContain('Mercado');
    expect(rosca).toContain('75%');
    const barras = render(createElement(BarrasMensais, { pontos: [{ mes: '2026-11', entrou: 100, saiu: 50 }, { mes: '2026-12', entrou: 200, saiu: 80 }], titulo: 'Teste' }));
    expect(barras).toContain('Entrou');
    expect(barras).toContain('dez');
  });
});
