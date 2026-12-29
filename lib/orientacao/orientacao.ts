// Regras puras da orientação: progresso do "Começar aqui", filtro da Ajuda,
// chaves de armazenamento por perfil e controle de versão das novidades.
import { normalizar } from '@/lib/busca/busca';

// --- Começar aqui ------------------------------------------------------------

export interface EntradaProgresso {
  /** Quem chegou aqui entrou com PIN: sempre verdadeiro numa sessão válida. */
  entrouComPin: boolean;
  temFoto: boolean;
  /** Já criou algum afazer. */
  criouAfazer: boolean;
  /** Já adicionou algum item numa lista. */
  criouItemDeLista: boolean;
  /** O módulo Finanças existe nesta versão do app? */
  financasDisponivel: boolean;
  /** Já fez o primeiro lançamento (só conta se Finanças existir). */
  fezLancamento: boolean;
}

export interface PassoProgresso {
  id: 'pin' | 'foto' | 'afazer' | 'lista' | 'lancamento';
  titulo: string;
  dica: string;
  feito: boolean;
  /** Passo ainda não disponível ("em breve"): não entra na conta. */
  desativado: boolean;
}

export interface Progresso {
  passos: PassoProgresso[];
  feitos: number;
  total: number;
  /** 0 a 100, só dos passos disponíveis. */
  percentual: number;
  completo: boolean;
}

export function calcularProgresso(e: EntradaProgresso): Progresso {
  const passos: PassoProgresso[] = [
    { id: 'pin', titulo: 'Criar o seu PIN', dica: 'Pronto: você entrou com o seu PIN.', feito: e.entrouComPin, desativado: false },
    { id: 'foto', titulo: 'Escolher a sua foto', dica: 'Toque na bolinha da foto, no alto da Página Inicial.', feito: e.temFoto, desativado: false },
    { id: 'afazer', titulo: 'Criar o primeiro afazer', dica: 'Menu, Afazeres, botão de adicionar.', feito: e.criouAfazer, desativado: false },
    { id: 'lista', titulo: 'Colocar um item numa lista', dica: 'Menu, Listas, Mercado.', feito: e.criouItemDeLista, desativado: false },
    {
      id: 'lancamento',
      titulo: e.financasDisponivel ? 'Fazer o primeiro lançamento' : 'Fazer o primeiro lançamento (em breve)',
      dica: e.financasDisponivel ? 'Menu, Finanças, novo lançamento.' : 'As Finanças chegam numa próxima atualização.',
      feito: e.financasDisponivel && e.fezLancamento,
      desativado: !e.financasDisponivel,
    },
  ];
  const ativos = passos.filter((p) => !p.desativado);
  const feitos = ativos.filter((p) => p.feito).length;
  const total = ativos.length;
  return {
    passos,
    feitos,
    total,
    percentual: total === 0 ? 0 : Math.round((feitos / total) * 100),
    completo: total > 0 && feitos === total,
  };
}

// --- Central de Ajuda --------------------------------------------------------

export interface TopicoAjuda {
  id: string;
  titulo: string;
  resumo: string;
  passos: string[];
  /** Palavras que as pessoas digitam mas que não estão no texto. */
  sinonimos?: string[];
}

/** Filtra os tópicos pelo que foi digitado (sem acento/maiúscula, todas as palavras). */
export function filtrarAjuda(topicos: TopicoAjuda[], consulta: string): TopicoAjuda[] {
  const palavras = normalizar(consulta).split(' ').filter(Boolean);
  if (palavras.length === 0) return topicos;
  return topicos.filter((t) => {
    const texto = normalizar([t.titulo, t.resumo, ...t.passos, ...(t.sinonimos ?? [])].join(' '));
    return palavras.every((p) => texto.includes(p));
  });
}

// --- Chaves de armazenamento por perfil ---------------------------------------

export type SecaoTour = 'home' | 'listas' | 'pets' | 'afazeres' | 'configuracoes';
export const SECOES_TOUR: SecaoTour[] = ['home', 'listas', 'pets', 'afazeres', 'configuracoes'];

export const chaveTour = (perfil: string, secao: SecaoTour) => `orientacao:tour:${perfil}:${secao}`;
export const chaveNovidades = (perfil: string) => `orientacao:novidades:${perfil}`;
export const chaveAvisoDispensado = (perfil: string) => `orientacao:aviso:${perfil}`;

// --- Novidades por versão ------------------------------------------------------

/** Mostra o modal se a pessoa ainda não viu esta versão. */
export function deveMostrarNovidades(versaoVista: string | null | undefined, versaoAtual: string): boolean {
  return versaoVista !== versaoAtual;
}

// --- Aviso de lembretes (F2) ---------------------------------------------------

/**
 * O banner some quando a pessoa dispensa, mas volta no dia seguinte e volta
 * na hora se aparecer um lembrete novo (a assinatura muda).
 */
export function assinaturaDoAviso(diaChave: string, idsDosLembretes: string[]): string {
  return `${diaChave}|${[...idsDosLembretes].sort().join(',')}`;
}

export function avisoDispensado(salva: string | null | undefined, atual: string): boolean {
  return Boolean(salva) && salva === atual;
}

export function textoDoAviso(atrasados: number, hoje: number): string {
  const partes: string[] = [];
  if (atrasados > 0) partes.push(`${atrasados} ${atrasados === 1 ? 'lembrete atrasado' : 'lembretes atrasados'}`);
  if (hoje > 0) partes.push(`${hoje} ${hoje === 1 ? 'lembrete para hoje' : 'lembretes para hoje'}`);
  return partes.join(' e ');
}
