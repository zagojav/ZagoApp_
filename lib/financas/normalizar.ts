// Converte o que vem do Firestore (documentos podem ter campos faltando ou
// tipos trocados) em objetos completos e seguros para a tela.
import type {
  Aporte, Categoria, ConfigFinancas, Conta, Divida, Meta, Orcamento, Recorrencia, ResumoMensal, Transacao,
} from './tipos';
import { CONFIG_PADRAO } from './tipos';

type Bruto = Record<string, unknown>;

const num = (v: unknown, padrao = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : padrao);
const numOuNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const txt = (v: unknown, padrao = ''): string => (typeof v === 'string' ? v : padrao);
const txtOuNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const bool = (v: unknown, padrao: boolean): boolean => (typeof v === 'boolean' ? v : padrao);

export function normalizarTransacao(id: string, d: Bruto): Transacao {
  const tipo = d.tipo === 'receita' || d.tipo === 'transferencia' ? d.tipo : 'despesa';
  return {
    id,
    tipo,
    valorCentavos: Math.max(0, Math.round(num(d.valorCentavos))),
    data: txt(d.data, '1970-01-01'),
    descricao: txt(d.descricao),
    categoriaId: txtOuNull(d.categoriaId),
    contaId: txtOuNull(d.contaId),
    contaDestinoId: txtOuNull(d.contaDestinoId),
    pago: bool(d.pago, true),
    pagoEm: txtOuNull(d.pagoEm),
    parcelaGrupoId: txtOuNull(d.parcelaGrupoId),
    parcelaNumero: numOuNull(d.parcelaNumero),
    parcelaTotal: numOuNull(d.parcelaTotal),
    recorrenciaId: txtOuNull(d.recorrenciaId),
    mesFatura: txtOuNull(d.mesFatura),
    criadoEm: num(d.criadoEm),
  };
}

export function normalizarConta(id: string, d: Bruto): Conta {
  const tipo = d.tipo === 'dinheiro' || d.tipo === 'poupanca' || d.tipo === 'cartao' ? d.tipo : 'corrente';
  return {
    id,
    nome: txt(d.nome, 'Conta'),
    tipo,
    saldoInicialCentavos: num(d.saldoInicialCentavos),
    saldoCentavos: num(d.saldoCentavos),
    diaFechamento: numOuNull(d.diaFechamento),
    diaVencimento: numOuNull(d.diaVencimento),
    limiteCentavos: numOuNull(d.limiteCentavos),
    arquivada: bool(d.arquivada, false),
    criadoEm: num(d.criadoEm),
  };
}

export function normalizarCategoria(id: string, d: Bruto): Categoria {
  const grupo = d.grupo === 'desejo' || d.grupo === 'objetivo' || d.grupo === 'renda' ? d.grupo : 'essencial';
  return {
    id,
    nome: txt(d.nome, 'Categoria'),
    icone: txt(d.icone, '📦'),
    tipo: d.tipo === 'receita' ? 'receita' : 'despesa',
    grupo,
    usos: Math.max(0, num(d.usos)),
    arquivada: bool(d.arquivada, false),
    ordem: num(d.ordem, 999),
  };
}

export function normalizarOrcamento(id: string, d: Bruto): Orcamento {
  return { id, categoriaId: txt(d.categoriaId, id), limiteCentavos: Math.max(0, num(d.limiteCentavos)) };
}

function normalizarAportes(v: unknown): Aporte[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((a): a is Bruto => !!a && typeof a === 'object')
    .map((a) => ({
      id: txt(a.id),
      data: txt(a.data),
      valorCentavos: num(a.valorCentavos),
      ...(typeof a.semana === 'number' ? { semana: a.semana } : {}),
    }));
}

export function normalizarMeta(id: string, d: Bruto): Meta {
  const tipos = ['reserva', 'viagem', 'carro', 'livre', 'desafio52'];
  return {
    id,
    nome: txt(d.nome, 'Meta'),
    tipo: (tipos.includes(d.tipo as string) ? d.tipo : 'livre') as Meta['tipo'],
    alvoCentavos: Math.max(0, num(d.alvoCentavos)),
    guardadoCentavos: Math.max(0, num(d.guardadoCentavos)),
    prazo: txtOuNull(d.prazo),
    criadaEm: txt(d.criadaEm, '1970-01-01'),
    baseSemanalCentavos: numOuNull(d.baseSemanalCentavos),
    aportes: normalizarAportes(d.aportes),
  };
}

export function normalizarDivida(id: string, d: Bruto): Divida {
  return {
    id,
    nome: txt(d.nome, 'Dívida'),
    saldoCentavos: Math.max(0, num(d.saldoCentavos)),
    taxaMensalPct: Math.max(0, num(d.taxaMensalPct)),
    minimoCentavos: Math.max(0, num(d.minimoCentavos)),
  };
}

export function normalizarRecorrencia(id: string, d: Bruto): Recorrencia {
  return {
    id,
    tipo: d.tipo === 'receita' ? 'receita' : 'despesa',
    valorCentavos: Math.max(0, num(d.valorCentavos)),
    descricao: txt(d.descricao),
    categoriaId: txtOuNull(d.categoriaId),
    contaId: txtOuNull(d.contaId),
    dia: Math.min(31, Math.max(1, Math.round(num(d.dia, 1)))),
    ativa: bool(d.ativa, true),
    ultimoMes: txtOuNull(d.ultimoMes),
    inicioMes: txt(d.inicioMes, '1970-01'),
  };
}

export function normalizarResumo(d: Bruto): ResumoMensal {
  const porCategoria: Record<string, number> = {};
  if (d.porCategoria && typeof d.porCategoria === 'object') {
    for (const [k, v] of Object.entries(d.porCategoria as Bruto)) {
      const n = num(v);
      if (n !== 0) porCategoria[k] = n;
    }
  }
  return { entrou: num(d.entrou), saiu: num(d.saiu), aReceber: num(d.aReceber), aPagar: num(d.aPagar), porCategoria };
}

export function normalizarConfig(d: Bruto | undefined): ConfigFinancas {
  if (!d) return { ...CONFIG_PADRAO };
  const metodos = ['50-30-20', 'envelopes', 'pague-se-primeiro', 'base-zero'];
  const dispensados: Record<string, string> = {};
  if (d.alertasDispensados && typeof d.alertasDispensados === 'object') {
    for (const [k, v] of Object.entries(d.alertasDispensados as Bruto)) if (typeof v === 'string') dispensados[k] = v;
  }
  return {
    ocultarSempre: bool(d.ocultarSempre, false),
    onboardingFeito: bool(d.onboardingFeito, false),
    rendaMensalCentavos: numOuNull(d.rendaMensalCentavos),
    metodo: metodos.includes(d.metodo as string) ? (d.metodo as ConfigFinancas['metodo']) : null,
    paguePrimeiroPct: num(d.paguePrimeiroPct, 10),
    alertasDispensados: dispensados,
    categoriasCriadas: bool(d.categoriasCriadas, false),
  };
}
