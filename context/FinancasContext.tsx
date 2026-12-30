// Estado das Finanças. Montado SÓ dentro da aba Finanças (não pesa nas outras).
//
//  - um listener por coleção, compartilhado por todas as telas da aba;
//  - extrato paginado por cursor (30 por página) do mês escolhido;
//  - toda gravação passa por `executar`: timeout de 10 s, erro amigável com
//    código pequeno, log "[FIN]" sem dado pessoal e reversão da tela otimista.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { increment, type DocumentData, type QueryDocumentSnapshot } from 'firebase/firestore';
import { useSessao } from '@/context/SessaoContext';
import { PROFILE_THEMES, type ProfileTheme } from '@/constants/profileTheme';
import { TOKENS_FINANCAS, type TokensFinancas } from '@/constants/financasTokens';
import { categoriasIniciais } from '@/lib/financas/categoriasPadrao';
import { hojeSP, mesDe, type DataISO, type MesISO } from '@/lib/financas/datas';
import { traduzirErro, logFin, type ErroFin } from '@/lib/financas/erros';
import { FILTROS_VAZIOS, ordenarExtrato, passaNosFiltros, type FiltrosExtrato } from '@/lib/financas/extrato';
import {
  escolherDoGrupo, lancamentoDoAporte, MENSAGEM_PROBLEMA, montarLancamentos, validarLancamento, type EntradaLancamento, type EscopoParcela,
} from '@/lib/financas/lancamento';
import {
  normalizarCategoria, normalizarConfig, normalizarConta, normalizarDivida, normalizarMeta, normalizarOrcamento,
  normalizarRecorrencia, normalizarResumo, normalizarTransacao,
} from '@/lib/financas/normalizar';
import { faturaDaCompra } from '@/lib/financas/fatura';
import {
  CONFIG_PADRAO, RESUMO_VAZIO,
  type Categoria, type ConfigFinancas, type Conta, type Divida, type Meta, type Orcamento, type Recorrencia, type ResumoMensal, type Transacao,
} from '@/lib/financas/tipos';
import * as repo from '@/services/financas/repositorio';
import type { PersonId } from '@/types/database';

export type Resultado<T = void> = { ok: true; valor: T } | { ok: false; erro: ErroFin };

/** Erro de UM listener (qual consulta falhou, pronto pra mostrar na tela). */
export interface ErroDeCarregamento extends ErroFin {
  etapa: string;
  etapaRotulo: string;
}

/** As 9 consultas que precisam carregar para a aba sair do "carregando". */
const ETAPAS_DE_CARREGAMENTO = ['config', 'contas', 'categorias', 'resumos', 'orcamentos', 'metas', 'dividas', 'recorrencias', 'pendentes'] as const;
/** Pseudo-etapa do aviso "ainda carregando depois de 10s" (não é uma consulta específica). */
const ETAPA_GERAL = '__geral__';
/** Nome amigável de cada etapa que pode dar erro, na ordem em que o aviso deve priorizar. */
const ROTULO_DA_ETAPA: Record<string, string> = {
  config: 'Preferências',
  contas: 'Contas',
  categorias: 'Categorias',
  resumos: 'Resumo do mês',
  orcamentos: 'Orçamentos',
  metas: 'Metas',
  dividas: 'Dívidas',
  recorrencias: 'Repetições',
  pendentes: 'Contas a pagar e a receber',
  'base-padrao': 'Categorias iniciais',
};
const ORDEM_DE_EXIBICAO = [...ETAPAS_DE_CARREGAMENTO, 'base-padrao'];

export interface EntradaNovoLancamento extends EntradaLancamento {
  /** "Repetir todo mês": cria uma recorrência junto. */
  repetir?: boolean;
}

export type MudancasLancamento = Partial<
  Pick<Transacao, 'tipo' | 'valorCentavos' | 'data' | 'descricao' | 'categoriaId' | 'contaId' | 'contaDestinoId' | 'pago'>
>;

interface EstadoExtrato {
  itens: Transacao[];
  cursor: QueryDocumentSnapshot | null;
  fim: boolean;
  carregando: boolean;
  carregandoMais: boolean;
  erro: ErroFin | null;
}

interface FinancasCtx {
  perfil: PersonId;
  tema: ProfileTheme;
  tk: TokensFinancas;
  hoje: DataISO;
  carregando: boolean;
  erro: ErroDeCarregamento | null;
  /** Tenta de novo só a consulta que falhou (ou, sem uma específica, tudo que ainda não carregou). */
  tentarNovamente: () => void;

  config: ConfigFinancas;
  contas: Conta[];
  categorias: Categoria[];
  resumos: Record<MesISO, ResumoMensal>;
  orcamentos: Orcamento[];
  metas: Meta[];
  dividas: Divida[];
  recorrencias: Recorrencia[];
  /** Lançamentos ainda não pagos/recebidos (de qualquer mês). */
  pendentes: Transacao[];

  mes: MesISO;
  setMes: (m: MesISO) => void;
  oculto: boolean;
  alternarOculto: () => void;

  filtros: FiltrosExtrato;
  setFiltros: (f: FiltrosExtrato) => void;
  extrato: EstadoExtrato;
  /** Lançamentos já filtrados (busca, conta, etc.) do mês escolhido. */
  visiveis: Transacao[];
  carregarMais: () => void;
  recarregarExtrato: () => void;

  lancar: (e: EntradaNovoLancamento) => Promise<Resultado<Transacao[]>>;
  editar: (antigo: Transacao, mudancas: MudancasLancamento, escopo: EscopoParcela) => Promise<Resultado<Transacao[]>>;
  excluir: (tx: Transacao, escopo: EscopoParcela) => Promise<Resultado<Transacao[]>>;
  restaurar: (txs: Transacao[]) => Promise<Resultado>;
  desfazerCriacao: (txs: Transacao[]) => Promise<Resultado<Transacao[]>>;
  marcarComoPago: (tx: Transacao) => Promise<Resultado<Transacao[]>>;
  duplicadas: (nova: Pick<Transacao, 'valorCentavos' | 'categoriaId' | 'data' | 'tipo'>) => Transacao | null;

  salvarConta: (c: Omit<Conta, 'id' | 'saldoCentavos' | 'criadoEm' | 'arquivada'> & { id?: string }) => Promise<Resultado<string>>;
  arquivarConta: (id: string, arquivada: boolean) => Promise<Resultado>;
  salvarCategoria: (c: Pick<Categoria, 'nome' | 'icone' | 'tipo' | 'grupo'> & { id?: string }) => Promise<Resultado<string>>;
  arquivarCategoria: (id: string, arquivada: boolean) => Promise<Resultado>;
  salvarOrcamentos: (limites: Record<string, number>) => Promise<Resultado>;
  removerOrcamento: (categoriaId: string) => Promise<Resultado>;
  salvarMeta: (m: Omit<Meta, 'id' | 'guardadoCentavos' | 'aportes'> & { id?: string }) => Promise<Resultado<string>>;
  /** `contaId` nulo guarda só na meta (sem lançamento); com conta, cria a despesa paga que tira o dinheiro de lá. */
  aportarNaMeta: (meta: Meta, valorCentavos: number, contaId: string | null, semana?: number) => Promise<Resultado>;
  removerAporteDaMeta: (meta: Meta, aporteId: string) => Promise<Resultado>;
  excluirMeta: (id: string) => Promise<Resultado>;
  salvarDivida: (d: Omit<Divida, 'id'> & { id?: string }) => Promise<Resultado<string>>;
  excluirDivida: (id: string) => Promise<Resultado>;
  salvarRecorrencia: (r: Omit<Recorrencia, 'id' | 'ultimoMes' | 'ativa'> & { id?: string; ativa?: boolean }) => Promise<Resultado<string>>;
  excluirRecorrencia: (id: string) => Promise<Resultado>;
  alternarRecorrencia: (r: Recorrencia) => Promise<Resultado>;
  salvarConfig: (parcial: Partial<ConfigFinancas>) => Promise<Resultado>;
  dispensarAlerta: (id: string) => Promise<Resultado>;
  exportarTudo: () => Promise<Resultado<Transacao[]>>;
  apagarTudo: () => Promise<Resultado>;
  comprasDaFatura: (contaId: string, mesFatura: MesISO) => Promise<Resultado<Transacao[]>>;
  /** Executa várias ações de configuração (onboarding) e depois gera as recorrências. */
  gerarRecorrenciasAgora: (lista?: Recorrencia[]) => Promise<Resultado<number>>;
}

const Contexto = createContext<FinancasCtx | null>(null);

export function useFinancas(): FinancasCtx {
  const c = useContext(Contexto);
  if (!c) throw new Error('useFinancas fora do FinancasProvider');
  return c;
}

const EXTRATO_VAZIO: EstadoExtrato = { itens: [], cursor: null, fim: false, carregando: true, carregandoMais: false, erro: null };

function mesclar(base: Transacao[], novos: Transacao[]): Transacao[] {
  const mapa = new Map(base.map((t) => [t.id, t]));
  for (const t of novos) mapa.set(t.id, t);
  return ordenarExtrato([...mapa.values()]);
}

/** Qual filtro vale a pena o servidor aplicar (os demais ficam no aparelho). */
function filtroDoServidor(f: FiltrosExtrato): repo.FiltroServidor | null {
  if (f.categoriaId) return { campo: 'categoriaId', valor: f.categoriaId };
  if (f.tipo) return { campo: 'tipo', valor: f.tipo };
  if (f.situacao !== 'todas') return { campo: 'pago', valor: f.situacao === 'pago' };
  return null;
}

export function FinancasProvider({ children }: { children: ReactNode }) {
  const { perfilDaSessao } = useSessao();
  if (!perfilDaSessao) return null;
  return <Interno perfil={perfilDaSessao}>{children}</Interno>;
}

function Interno({ perfil, children }: { perfil: PersonId; children: ReactNode }) {
  const tema = PROFILE_THEMES[perfil];
  const tk = TOKENS_FINANCAS[perfil];

  const [hoje, setHoje] = useState<DataISO>(() => hojeSP());
  const [mes, setMes] = useState<MesISO>(() => mesDe(hojeSP()));
  const [prontos, setProntos] = useState<Record<string, boolean>>({});
  // Um erro por consulta: uma que falha não esconde nem derruba as outras.
  const [errosPorEtapa, setErrosPorEtapa] = useState<Record<string, ErroFin | null>>({});
  const retentarRef = useRef<Record<string, () => Promise<void>>>({});

  const marcarOk = useCallback((etapa: string) => {
    setProntos((p) => (p[etapa] ? p : { ...p, [etapa]: true }));
    setErrosPorEtapa((cur) => (cur[etapa] ? { ...cur, [etapa]: null } : cur));
  }, []);
  const marcarErro = useCallback(
    (etapa: string) => (e: unknown) => {
      logFin(`ouvir-${etapa}`, e);
      setErrosPorEtapa((cur) => ({ ...cur, [etapa]: traduzirErro(e, 'leitura') }));
      setProntos((p) => (p[etapa] ? p : { ...p, [etapa]: true }));
    },
    []
  );

  const [config, setConfig] = useState<ConfigFinancas>(CONFIG_PADRAO);
  const [contas, setContas] = useState<Conta[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [resumos, setResumos] = useState<Record<MesISO, ResumoMensal>>({});
  const [orcamentos, setOrcamentos] = useState<Orcamento[]>([]);
  const [metas, setMetas] = useState<Meta[]>([]);
  const [dividas, setDividas] = useState<Divida[]>([]);
  const [recorrencias, setRecorrencias] = useState<Recorrencia[]>([]);
  const [pendentes, setPendentes] = useState<Transacao[]>([]);
  const [oculto, setOculto] = useState(false);
  const ocultoInicializado = useRef(false);

  // Hoje muda quando o app volta ao primeiro plano depois da meia-noite.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') setHoje(hojeSP());
    });
    return () => sub.remove();
  }, []);

  // ---- Um listener por coleção (e uma leitura avulsa igual, pro "Tentar de novo" de um só) ----
  useEffect(() => {
    const aplicarConfig = (d: DocumentData | undefined) => { setConfig(normalizarConfig(d)); marcarOk('config'); };
    const aplicarContas = (ds: { id: string; dados: DocumentData }[]) => { setContas(ds.map((d) => normalizarConta(d.id, d.dados))); marcarOk('contas'); };
    const aplicarCategorias = (ds: { id: string; dados: DocumentData }[]) => { setCategorias(ds.map((d) => normalizarCategoria(d.id, d.dados))); marcarOk('categorias'); };
    const aplicarResumos = (ds: { id: string; dados: DocumentData }[]) => {
      const r: Record<MesISO, ResumoMensal> = {};
      for (const d of ds) r[d.id] = normalizarResumo(d.dados);
      setResumos(r);
      marcarOk('resumos');
    };
    const aplicarOrcamentos = (ds: { id: string; dados: DocumentData }[]) => { setOrcamentos(ds.map((d) => normalizarOrcamento(d.id, d.dados))); marcarOk('orcamentos'); };
    const aplicarMetas = (ds: { id: string; dados: DocumentData }[]) => { setMetas(ds.map((d) => normalizarMeta(d.id, d.dados))); marcarOk('metas'); };
    const aplicarDividas = (ds: { id: string; dados: DocumentData }[]) => { setDividas(ds.map((d) => normalizarDivida(d.id, d.dados))); marcarOk('dividas'); };
    const aplicarRecorrencias = (ds: { id: string; dados: DocumentData }[]) => { setRecorrencias(ds.map((d) => normalizarRecorrencia(d.id, d.dados))); marcarOk('recorrencias'); };
    const aplicarPendentes = (ds: { id: string; dados: DocumentData }[]) => { setPendentes(ds.map((d) => normalizarTransacao(d.id, d.dados))); marcarOk('pendentes'); };

    const cancelar = [
      repo.ouvirConfig(perfil, aplicarConfig, marcarErro('config')),
      repo.ouvirColecao(perfil, 'contas', aplicarContas, marcarErro('contas')),
      repo.ouvirColecao(perfil, 'categorias', aplicarCategorias, marcarErro('categorias')),
      repo.ouvirColecao(perfil, 'resumos', aplicarResumos, marcarErro('resumos'), repo.restricaoResumos()),
      repo.ouvirColecao(perfil, 'orcamentos', aplicarOrcamentos, marcarErro('orcamentos')),
      repo.ouvirColecao(perfil, 'metas', aplicarMetas, marcarErro('metas')),
      repo.ouvirColecao(perfil, 'dividas', aplicarDividas, marcarErro('dividas')),
      repo.ouvirColecao(perfil, 'recorrencias', aplicarRecorrencias, marcarErro('recorrencias')),
      repo.ouvirColecao(perfil, 'transacoes', aplicarPendentes, marcarErro('pendentes'), repo.restricaoPendentes()),
    ];

    // Mesmas leituras, uma vez só: é o que o botão "Tentar de novo" de UM cartão chama.
    retentarRef.current = {
      config: async () => { try { aplicarConfig(await repo.lerConfigUmaVez(perfil)); } catch (e) { marcarErro('config')(e); } },
      contas: async () => { try { aplicarContas(await repo.lerColecaoUmaVez(perfil, 'contas')); } catch (e) { marcarErro('contas')(e); } },
      categorias: async () => { try { aplicarCategorias(await repo.lerColecaoUmaVez(perfil, 'categorias')); } catch (e) { marcarErro('categorias')(e); } },
      resumos: async () => { try { aplicarResumos(await repo.lerColecaoUmaVez(perfil, 'resumos', repo.restricaoResumos())); } catch (e) { marcarErro('resumos')(e); } },
      orcamentos: async () => { try { aplicarOrcamentos(await repo.lerColecaoUmaVez(perfil, 'orcamentos')); } catch (e) { marcarErro('orcamentos')(e); } },
      metas: async () => { try { aplicarMetas(await repo.lerColecaoUmaVez(perfil, 'metas')); } catch (e) { marcarErro('metas')(e); } },
      dividas: async () => { try { aplicarDividas(await repo.lerColecaoUmaVez(perfil, 'dividas')); } catch (e) { marcarErro('dividas')(e); } },
      recorrencias: async () => { try { aplicarRecorrencias(await repo.lerColecaoUmaVez(perfil, 'recorrencias')); } catch (e) { marcarErro('recorrencias')(e); } },
      pendentes: async () => { try { aplicarPendentes(await repo.lerColecaoUmaVez(perfil, 'transacoes', repo.restricaoPendentes())); } catch (e) { marcarErro('pendentes')(e); } },
    };

    return () => cancelar.forEach((c) => c());
  }, [perfil, marcarOk, marcarErro]);

  const carregando = !ETAPAS_DE_CARREGAMENTO.every((n) => prontos[n]);

  // Se depois de 10 s ainda não carregou (sem rede, por exemplo), avisa em vez de ficar em branco.
  const carregandoRef = useRef(carregando);
  carregandoRef.current = carregando;
  useEffect(() => {
    const t = setTimeout(() => {
      if (carregandoRef.current) {
        setErrosPorEtapa((cur) => (cur[ETAPA_GERAL] ? cur : { ...cur, [ETAPA_GERAL]: traduzirErro({ code: 'timeout' }, 'leitura') }));
      }
    }, repo.TEMPO_LIMITE_MS);
    return () => clearTimeout(t);
  }, [perfil]);
  // Carregou depois do aviso de demora: o aviso geral some sozinho (os de cada consulta ficam até ela dar certo).
  useEffect(() => {
    if (!carregando) setErrosPorEtapa((cur) => (cur[ETAPA_GERAL] ? { ...cur, [ETAPA_GERAL]: null } : cur));
  }, [carregando]);

  // Erro a mostrar na tela: a primeira consulta (na ordem em que aparecem) que falhou; se nenhuma
  // específica falhou, o aviso geral de "ainda carregando".
  const erro = useMemo<ErroDeCarregamento | null>(() => {
    for (const etapa of ORDEM_DE_EXIBICAO) {
      const e = errosPorEtapa[etapa];
      if (e) return { ...e, etapa, etapaRotulo: ROTULO_DA_ETAPA[etapa] };
    }
    const geral = errosPorEtapa[ETAPA_GERAL];
    return geral ? { ...geral, etapa: ETAPA_GERAL, etapaRotulo: 'Carregamento' } : null;
  }, [errosPorEtapa]);

  // Sai sozinho assim que os dados chegarem (cada `marcarOk` já limpa o erro da própria consulta);
  // o botão da tela só precisa chamar isto para refazer exatamente o que falhou. Sem uma consulta
  // específica registrada (aviso geral, ou a criação das categorias iniciais), refaz tudo que
  // ainda não carregou — é um fallback seguro, nunca pior do que o botão fazia antes.
  const tentarNovamente = useCallback(() => {
    const fn = erro && erro.etapa !== ETAPA_GERAL ? retentarRef.current[erro.etapa] : undefined;
    if (fn) {
      fn();
      return;
    }
    Object.values(retentarRef.current).forEach((tentar) => tentar());
  }, [erro]);

  // "Abrir sempre oculto": aplica uma única vez quando a configuração chega.
  useEffect(() => {
    if (prontos.config && !ocultoInicializado.current) {
      ocultoInicializado.current = true;
      setOculto(config.ocultarSempre);
    }
  }, [prontos.config, config.ocultarSempre]);

  const conhecidos = useMemo<repo.Conhecidos>(
    () => ({ contas: new Set(contas.map((c) => c.id)), categorias: new Set(categorias.map((c) => c.id)) }),
    [contas, categorias]
  );
  const conhecidosRef = useRef(conhecidos);
  conhecidosRef.current = conhecidos;

  // ---- Primeira abertura: categorias padrão e uma conta ----
  const baseCriada = useRef(false);
  useEffect(() => {
    if (carregando || baseCriada.current) return;
    if (config.categoriasCriadas || categorias.length > 0) {
      baseCriada.current = true;
      return;
    }
    baseCriada.current = true;
    const lista = categoriasIniciais().map((c) => {
      const { id, ...dados } = c;
      return { id, dados };
    });
    const temConta = contas.length > 0;
    repo
      .criarBasePadrao(perfil, lista, temConta ? null : { id: 'carteira', dados: { nome: 'Carteira', tipo: 'dinheiro', saldoInicialCentavos: 0, saldoCentavos: 0, diaFechamento: null, diaVencimento: null, limiteCentavos: null, arquivada: false, criadoEm: Date.now() } })
      .catch((e) => {
        baseCriada.current = false;
        logFin('base-padrao', e);
        setErrosPorEtapa((cur) => ({ ...cur, 'base-padrao': traduzirErro(e) }));
      });
  }, [carregando, config.categoriasCriadas, categorias.length, contas.length, perfil]);

  // ---- Recorrências do mês: geradas uma vez ao abrir ----
  const recorrenciasGeradas = useRef(false);
  useEffect(() => {
    if (carregando || recorrenciasGeradas.current || categorias.length === 0) return;
    recorrenciasGeradas.current = true;
    repo.gerarRecorrencias(perfil, recorrencias, contas, hoje, conhecidosRef.current).catch((e) => logFin('gerar-recorrencias', e));
  }, [carregando, categorias.length, recorrencias, contas, hoje, perfil]);

  // ---- Extrato do mês, paginado ----
  const [filtros, setFiltrosEstado] = useState<FiltrosExtrato>(FILTROS_VAZIOS);
  const [extrato, setExtrato] = useState<EstadoExtrato>(EXTRATO_VAZIO);
  const extratoRef = useRef(extrato);
  extratoRef.current = extrato;
  const [versao, setVersao] = useState(0);
  const pedido = useRef(0);

  const filtroServidor = useMemo(() => filtroDoServidor(filtros), [filtros]);
  const chaveServidor = filtroServidor ? `${filtroServidor.campo}:${String(filtroServidor.valor)}` : '';
  const filtrosRef = useRef(filtros);
  filtrosRef.current = filtros;
  const categoriasRef = useRef(categorias);
  categoriasRef.current = categorias;
  const contasRef = useRef(contas);
  contasRef.current = contas;

  const casam = useCallback(
    (t: Transacao) => passaNosFiltros(t, filtrosRef.current, categoriasRef.current, contasRef.current),
    []
  );

  useEffect(() => {
    const meu = ++pedido.current;
    setExtrato({ ...EXTRATO_VAZIO });
    repo
      .buscarPagina(perfil, mes, filtroServidor, null)
      .then((p) => {
        if (meu !== pedido.current) return;
        setExtrato({ itens: p.itens, cursor: p.cursor, fim: p.fim, carregando: false, carregandoMais: false, erro: null });
      })
      .catch((e) => {
        if (meu !== pedido.current) return;
        logFin('extrato', e);
        setExtrato({ ...EXTRATO_VAZIO, carregando: false, fim: true, erro: traduzirErro(e, 'leitura') });
      });
    // chaveServidor resume o filtroServidor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perfil, mes, chaveServidor, versao]);

  const carregarMais = useCallback(() => {
    const atual = extratoRef.current;
    if (atual.carregando || atual.carregandoMais || atual.fim) return;
    const meu = pedido.current;
    setExtrato((e) => ({ ...e, carregandoMais: true }));
    (async () => {
      let cursor = atual.cursor;
      let itens = atual.itens;
      let fim = false;
      // Com filtros no aparelho, uma página pode não ter nada que sirva: busca mais, até 4 vezes.
      for (let i = 0; i < 4 && !fim; i++) {
        const p = await repo.buscarPagina(perfil, mes, filtroDoServidor(filtrosRef.current), cursor);
        itens = mesclar(itens, p.itens);
        cursor = p.cursor;
        fim = p.fim;
        if (p.itens.some(casam)) break;
      }
      if (meu !== pedido.current) return;
      setExtrato((e) => ({ ...e, itens, cursor, fim, carregandoMais: false }));
    })().catch((e) => {
      logFin('extrato-mais', e);
      if (meu === pedido.current) setExtrato((x) => ({ ...x, carregandoMais: false, erro: traduzirErro(e, 'leitura') }));
    });
  }, [perfil, mes, casam]);

  const recarregarExtrato = useCallback(() => setVersao((v) => v + 1), []);

  const visiveis = useMemo(
    () => extrato.itens.filter((t) => passaNosFiltros(t, filtros, categorias, contas)),
    [extrato.itens, filtros, categorias, contas]
  );

  // ---- Gravação com reversão ----
  async function executar<T>(etapa: string, fn: () => Promise<T>, reverter?: () => void): Promise<Resultado<T>> {
    try {
      return { ok: true, valor: await fn() };
    } catch (e) {
      const erroFin = traduzirErro(e);
      logFin(etapa, e);
      // Se estourou o tempo, a gravação pode ainda chegar ao servidor: mantém a tela como está.
      if (erroFin.tipo !== 'tempo') reverter?.();
      return { ok: false, erro: erroFin };
    }
  }

  const tocarExtrato = useCallback(
    (remover: string[], inserir: Transacao[]) => {
      setExtrato((e) => {
        const semRemovidos = e.itens.filter((t) => !remover.includes(t.id));
        const doMes = inserir.filter((t) => mesDe(t.data) === mes);
        return { ...e, itens: mesclar(semRemovidos, doMes) };
      });
    },
    [mes]
  );

  const lancar = useCallback<FinancasCtx['lancar']>(
    async (entrada) => {
      const problema = validarLancamento(entrada);
      if (problema) return { ok: false, erro: traduzirErro(new Error(MENSAGEM_PROBLEMA[problema])) };
      const conta = contasRef.current.find((c) => c.id === entrada.contaId);
      let recorrencia: Recorrencia | undefined;
      const recId = entrada.repetir && entrada.tipo !== 'transferencia' ? repo.novoId(perfil, 'recorrencias') : null;
      const txs = montarLancamentos(
        { ...entrada, parcelas: entrada.repetir ? 1 : entrada.parcelas, recorrenciaId: recId },
        { hoje, conta, novoId: () => repo.novoId(perfil), agora: Date.now() }
      );
      if (recId && entrada.tipo !== 'transferencia') {
        recorrencia = {
          id: recId,
          tipo: entrada.tipo,
          valorCentavos: entrada.valorCentavos,
          descricao: entrada.descricao.trim().slice(0, 120),
          categoriaId: entrada.categoriaId,
          contaId: entrada.contaId,
          dia: Number(entrada.data.slice(8, 10)),
          ativa: true,
          ultimoMes: mesDe(entrada.data),
          inicioMes: mesDe(entrada.data),
        };
      }
      const antes = extratoRef.current.itens;
      tocarExtrato([], txs);
      const r = await executar('lancar', () => repo.criarLancamentos(perfil, txs, conhecidosRef.current, recorrencia), () => setExtrato((e) => ({ ...e, itens: antes })));
      return r.ok ? { ok: true, valor: txs } : r;
    },
    [perfil, hoje, tocarExtrato]
  );

  /** Aplica as mudanças da tela a UM lançamento. Só mexe nos campos que vieram em `mudancas`. */
  const aplicarMudancas = useCallback(
    (t: Transacao, alvo: Transacao, mudancas: MudancasLancamento): Transacao => {
      const conta = contasRef.current.find((c) => (mudancas.contaId ?? alvo.contaId) === c.id);
      const ehAlvo = t.id === alvo.id;
      const novo: Transacao = { ...t };
      if (mudancas.tipo !== undefined) novo.tipo = mudancas.tipo;
      if (mudancas.valorCentavos !== undefined) novo.valorCentavos = mudancas.valorCentavos;
      if (mudancas.descricao !== undefined) novo.descricao = mudancas.descricao.trim().slice(0, 120);
      if (mudancas.categoriaId !== undefined) novo.categoriaId = mudancas.categoriaId;
      if (mudancas.contaId !== undefined) novo.contaId = mudancas.contaId;
      if (mudancas.contaDestinoId !== undefined) novo.contaDestinoId = mudancas.contaDestinoId;
      // Data e situação (pago) só mudam na parcela que a pessoa tocou: as outras seguem o próprio calendário.
      if (mudancas.data !== undefined && ehAlvo) novo.data = mudancas.data;
      if (novo.tipo === 'transferencia') novo.categoriaId = null;
      else novo.contaDestinoId = null;
      if (mudancas.pago !== undefined && ehAlvo) {
        novo.pago = mudancas.pago;
        novo.pagoEm = mudancas.pago ? (t.pago ? t.pagoEm : hoje) : null;
      }
      novo.mesFatura =
        conta && conta.tipo === 'cartao' && conta.diaFechamento && conta.diaVencimento && novo.tipo === 'despesa'
          ? faturaDaCompra(novo.data, conta.diaFechamento, conta.diaVencimento).mesFatura
          : null;
      return novo;
    },
    [hoje]
  );

  /** Ids que precisam ser lidos: só o próprio ou o grupo de parcelas inteiro (a seleção fina é feita na transação). */
  const idsDoEscopo = useCallback(
    async (tx: Transacao, escopo: EscopoParcela): Promise<string[]> => {
      if (!tx.parcelaGrupoId || escopo === 'esta') return [tx.id];
      const todos = await repo.idsDoGrupo(perfil, tx.parcelaGrupoId);
      return todos.includes(tx.id) ? todos : [...todos, tx.id];
    },
    [perfil]
  );

  const editar = useCallback<FinancasCtx['editar']>(
    async (antigo, mudancas, escopo) => {
      const antes = extratoRef.current.itens;
      return executar(
        'editar',
        async () => {
          const ids = await idsDoEscopo(antigo, escopo);
          const { depois, antes: removidas } = await repo.trocarLancamentos(
            perfil,
            ids,
            (atuais) => {
              const selecionadas = escolherDoGrupo(atuais, antigo, escopo).filter((t) => atuais.some((a) => a.id === t.id));
              return { remover: selecionadas, inserir: selecionadas.map((t) => aplicarMudancas(t, antigo, mudancas)) };
            },
            conhecidosRef.current
          );
          tocarExtrato(removidas.map((t) => t.id), depois);
          return depois;
        },
        () => setExtrato((e) => ({ ...e, itens: antes }))
      );
    },
    [perfil, aplicarMudancas, idsDoEscopo, tocarExtrato]
  );

  const excluir = useCallback<FinancasCtx['excluir']>(
    async (tx, escopo) => {
      const antes = extratoRef.current.itens;
      // Excluir só um lançamento some da tela na hora; volta se der erro.
      if (!tx.parcelaGrupoId || escopo === 'esta') tocarExtrato([tx.id], []);
      return executar(
        'excluir',
        async () => {
          const ids = await idsDoEscopo(tx, escopo);
          const { antes: removidas } = await repo.trocarLancamentos(
            perfil,
            ids,
            (atuais) => ({ remover: escolherDoGrupo(atuais, tx, escopo).filter((t) => atuais.some((a) => a.id === t.id)), inserir: [] }),
            conhecidosRef.current
          );
          tocarExtrato(removidas.map((t) => t.id), []);
          return removidas;
        },
        () => setExtrato((e) => ({ ...e, itens: antes }))
      );
    },
    [perfil, idsDoEscopo, tocarExtrato]
  );

  const restaurar = useCallback<FinancasCtx['restaurar']>(
    async (txs) => {
      const antes = extratoRef.current.itens;
      tocarExtrato([], txs);
      return executar('restaurar', () => repo.criarLancamentos(perfil, txs, conhecidosRef.current), () => setExtrato((e) => ({ ...e, itens: antes })));
    },
    [perfil, tocarExtrato]
  );

  const desfazerCriacao = useCallback<FinancasCtx['desfazerCriacao']>(
    async (txs) => {
      const antes = extratoRef.current.itens;
      const ids = txs.map((t) => t.id);
      tocarExtrato(ids, []);
      return executar(
        'desfazer',
        async () => (await repo.trocarLancamentos(perfil, ids, (atuais) => ({ remover: atuais, inserir: [] }), conhecidosRef.current)).antes,
        () => setExtrato((e) => ({ ...e, itens: antes }))
      );
    },
    [perfil, tocarExtrato]
  );

  const marcarComoPago = useCallback<FinancasCtx['marcarComoPago']>((tx) => editar(tx, { pago: true }, 'esta'), [editar]);

  const duplicadas = useCallback<FinancasCtx['duplicadas']>(
    (nova) =>
      extratoRef.current.itens.find(
        (t) => t.valorCentavos === nova.valorCentavos && t.categoriaId === nova.categoriaId && t.data === nova.data && t.tipo === nova.tipo
      ) ?? null,
    []
  );

  // ---- Documentos simples ----
  const salvarConta = useCallback<FinancasCtx['salvarConta']>(
    (c) =>
      executar('salvar-conta', async () => {
        const id = c.id ?? repo.novoId(perfil, 'contas');
        const existente = contasRef.current.find((x) => x.id === id);
        const base = {
          nome: c.nome.trim().slice(0, 60),
          tipo: c.tipo,
          saldoInicialCentavos: c.saldoInicialCentavos,
          diaFechamento: c.tipo === 'cartao' ? c.diaFechamento : null,
          diaVencimento: c.tipo === 'cartao' ? c.diaVencimento : null,
          limiteCentavos: c.limiteCentavos,
        };
        if (existente) {
          // Mudar o saldo inicial move o saldo atual pela diferença.
          const dif = c.saldoInicialCentavos - existente.saldoInicialCentavos;
          await repo.gravarDocumento(perfil, 'contas', id, dif ? { ...base, saldoCentavos: increment(dif) } : base, true);
        } else {
          await repo.gravarDocumento(perfil, 'contas', id, { ...base, saldoCentavos: c.saldoInicialCentavos, arquivada: false, criadoEm: Date.now() });
        }
        return id;
      }),
    [perfil]
  );

  const arquivarConta = useCallback<FinancasCtx['arquivarConta']>(
    (id, arquivada) => executar('arquivar-conta', () => repo.gravarDocumento(perfil, 'contas', id, { arquivada }, true)),
    [perfil]
  );

  const salvarCategoria = useCallback<FinancasCtx['salvarCategoria']>(
    (c) =>
      executar('salvar-categoria', async () => {
        const id = c.id ?? repo.novoId(perfil, 'categorias');
        const dados = { nome: c.nome.trim().slice(0, 40), icone: c.icone.slice(0, 8), tipo: c.tipo, grupo: c.grupo };
        if (c.id) await repo.gravarDocumento(perfil, 'categorias', id, dados, true);
        else await repo.gravarDocumento(perfil, 'categorias', id, { ...dados, usos: 0, arquivada: false, ordem: categoriasRef.current.length });
        return id;
      }),
    [perfil]
  );

  const arquivarCategoria = useCallback<FinancasCtx['arquivarCategoria']>(
    (id, arquivada) => executar('arquivar-categoria', () => repo.gravarDocumento(perfil, 'categorias', id, { arquivada }, true)),
    [perfil]
  );

  const salvarOrcamentos = useCallback<FinancasCtx['salvarOrcamentos']>(
    (limites) =>
      executar('salvar-orcamentos', () =>
        repo.gravarVarios(
          perfil,
          Object.entries(limites).map(([categoriaId, limiteCentavos]) => ({ nome: 'orcamentos' as const, id: categoriaId, dados: { categoriaId, limiteCentavos } }))
        )
      ),
    [perfil]
  );

  const removerOrcamento = useCallback<FinancasCtx['removerOrcamento']>(
    (categoriaId) => executar('remover-orcamento', () => repo.apagarDocumento(perfil, 'orcamentos', categoriaId)),
    [perfil]
  );

  const salvarMeta = useCallback<FinancasCtx['salvarMeta']>(
    (m) =>
      executar('salvar-meta', async () => {
        const id = m.id ?? repo.novoId(perfil, 'metas');
        const dados = {
          nome: m.nome.trim().slice(0, 60),
          tipo: m.tipo,
          alvoCentavos: m.alvoCentavos,
          prazo: m.prazo,
          criadaEm: m.criadaEm,
          baseSemanalCentavos: m.baseSemanalCentavos,
        };
        if (m.id) await repo.gravarDocumento(perfil, 'metas', id, dados, true);
        else await repo.gravarDocumento(perfil, 'metas', id, { ...dados, guardadoCentavos: 0, aportes: [] });
        return id;
      }),
    [perfil]
  );

  const aportarNaMeta = useCallback<FinancasCtx['aportarNaMeta']>(
    (meta, valorCentavos, contaId, semana) =>
      executar('aporte', async () => {
        if (!Number.isInteger(valorCentavos) || valorCentavos <= 0) throw new Error('Valor inválido');
        const { transacao, aporte } = lancamentoDoAporte(
          { metaNome: meta.nome, valorCentavos, contaId, data: hoje, semana },
          { novoId: () => repo.novoId(perfil), agora: Date.now() }
        );
        await repo.aportarComLancamento(perfil, meta.id, aporte, contaId ? transacao : null, conhecidosRef.current);
      }),
    [perfil, hoje]
  );

  const removerAporteDaMeta = useCallback<FinancasCtx['removerAporteDaMeta']>(
    (meta, aporteId) => executar('remover-aporte', () => repo.removerAporte(perfil, meta.id, aporteId, conhecidosRef.current)),
    [perfil]
  );

  const excluirMeta = useCallback<FinancasCtx['excluirMeta']>(
    (id) => executar('excluir-meta', () => repo.apagarDocumento(perfil, 'metas', id)),
    [perfil]
  );

  const salvarDivida = useCallback<FinancasCtx['salvarDivida']>(
    (d) =>
      executar('salvar-divida', async () => {
        const id = d.id ?? repo.novoId(perfil, 'dividas');
        await repo.gravarDocumento(perfil, 'dividas', id, {
          nome: d.nome.trim().slice(0, 60),
          saldoCentavos: d.saldoCentavos,
          taxaMensalPct: d.taxaMensalPct,
          minimoCentavos: d.minimoCentavos,
        });
        return id;
      }),
    [perfil]
  );

  const excluirDivida = useCallback<FinancasCtx['excluirDivida']>(
    (id) => executar('excluir-divida', () => repo.apagarDocumento(perfil, 'dividas', id)),
    [perfil]
  );

  const salvarRecorrencia = useCallback<FinancasCtx['salvarRecorrencia']>(
    (r) =>
      executar('salvar-recorrencia', async () => {
        const id = r.id ?? repo.novoId(perfil, 'recorrencias');
        const dados = {
          tipo: r.tipo,
          valorCentavos: r.valorCentavos,
          descricao: r.descricao.trim().slice(0, 120),
          categoriaId: r.categoriaId,
          contaId: r.contaId,
          dia: r.dia,
          inicioMes: r.inicioMes,
        };
        if (r.id) await repo.gravarDocumento(perfil, 'recorrencias', id, dados, true);
        else await repo.gravarDocumento(perfil, 'recorrencias', id, { ...dados, ativa: r.ativa ?? true, ultimoMes: null });
        return id;
      }),
    [perfil]
  );

  const excluirRecorrencia = useCallback<FinancasCtx['excluirRecorrencia']>(
    (id) => executar('excluir-recorrencia', () => repo.apagarDocumento(perfil, 'recorrencias', id)),
    [perfil]
  );

  const alternarRecorrencia = useCallback<FinancasCtx['alternarRecorrencia']>(
    (r) => executar('alternar-recorrencia', () => repo.gravarDocumento(perfil, 'recorrencias', r.id, { ativa: !r.ativa }, true)),
    [perfil]
  );

  const salvarConfig = useCallback<FinancasCtx['salvarConfig']>(
    (parcial) => executar('salvar-config', () => repo.gravarConfig(perfil, parcial)),
    [perfil]
  );

  const dispensarAlerta = useCallback<FinancasCtx['dispensarAlerta']>(
    (id) => executar('dispensar-alerta', () => repo.gravarConfig(perfil, { alertasDispensados: { [id]: mes } })),
    [perfil, mes]
  );

  const exportarTudo = useCallback<FinancasCtx['exportarTudo']>(() => executar('exportar', () => repo.buscarTodas(perfil)), [perfil]);

  const apagarTudo = useCallback<FinancasCtx['apagarTudo']>(
    () =>
      executar('apagar-tudo', async () => {
        await repo.apagarTudo(perfil);
        baseCriada.current = false;
        recorrenciasGeradas.current = false;
        setVersao((v) => v + 1);
      }),
    [perfil]
  );

  const comprasDaFatura = useCallback<FinancasCtx['comprasDaFatura']>(
    (contaId, mesFatura) => executar('fatura', () => repo.comprasDaFatura(perfil, contaId, mesFatura)),
    [perfil]
  );

  const gerarRecorrenciasAgora = useCallback<FinancasCtx['gerarRecorrenciasAgora']>(
    (lista) => executar('gerar-agora', () => repo.gerarRecorrencias(perfil, lista ?? recorrencias, contas, hoje, conhecidosRef.current)),
    [perfil, recorrencias, contas, hoje]
  );

  const valor: FinancasCtx = {
    perfil, tema, tk, hoje, carregando, erro, tentarNovamente,
    config, contas, categorias, resumos, orcamentos, metas, dividas, recorrencias, pendentes,
    mes, setMes, oculto, alternarOculto: () => setOculto((o) => !o),
    filtros, setFiltros: setFiltrosEstado, extrato, visiveis, carregarMais, recarregarExtrato,
    lancar, editar, excluir, restaurar, desfazerCriacao, marcarComoPago, duplicadas,
    salvarConta, arquivarConta, salvarCategoria, arquivarCategoria, salvarOrcamentos, removerOrcamento,
    salvarMeta, aportarNaMeta, removerAporteDaMeta, excluirMeta, salvarDivida, excluirDivida,
    salvarRecorrencia, excluirRecorrencia, alternarRecorrencia, salvarConfig, dispensarAlerta,
    exportarTudo, apagarTudo, comprasDaFatura, gerarRecorrenciasAgora,
  };
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Resumo do mês (zerado se ainda não existe). */
export function useResumo(mes: MesISO): ResumoMensal {
  const { resumos } = useFinancas();
  return resumos[mes] ?? RESUMO_VAZIO;
}
