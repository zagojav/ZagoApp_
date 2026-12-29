// Leitor e gerador de CSV da lista de compras. Lógica pura (sem react-native
// e sem Firebase), por isso é testável com vitest.
import type { ShoppingAisle, ShoppingUnit } from '@/types/database';
import { centavosParaTexto, parsePrecoCentavos } from './dinheiro';

export const LIMITE_LINHAS = 500;
export const LIMITE_BYTES = 1024 * 1024; // 1 MB

export const CORREDORES: ShoppingAisle[] = [
  'Grãos', 'Frios', 'Bebidas', 'Limpeza', 'Hortifruti', 'Higiene', 'Carnes', 'Padaria', 'Outros',
];
export const UNIDADES: ShoppingUnit[] = ['un', 'kg', 'g', 'L', 'ml', 'pacote', 'caixa'];

/** Minúsculas, sem acento, sem espaços nas pontas e com espaços internos simples. */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// --- Bytes para texto -------------------------------------------------------

const CP1252_ALTO: Record<number, string> = {
  0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ', 0x89: '‰',
  0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•',
  0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›', 0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ',
};

/** UTF-8 estrito. Devolve null se os bytes não forem UTF-8 válido. */
function decodificarUtf8Estrito(b: Uint8Array): string | null {
  let saida = '';
  let i = 0;
  while (i < b.length) {
    const c = b[i];
    if (c < 0x80) {
      saida += String.fromCharCode(c);
      i += 1;
      continue;
    }
    let extra: number;
    let ponto: number;
    if (c >= 0xc2 && c <= 0xdf) { extra = 1; ponto = c & 0x1f; }
    else if (c >= 0xe0 && c <= 0xef) { extra = 2; ponto = c & 0x0f; }
    else if (c >= 0xf0 && c <= 0xf4) { extra = 3; ponto = c & 0x07; }
    else return null;
    for (let k = 1; k <= extra; k++) {
      const cont = b[i + k];
      if (cont === undefined || (cont & 0xc0) !== 0x80) return null;
      ponto = (ponto << 6) | (cont & 0x3f);
    }
    const minimo = extra === 1 ? 0x80 : extra === 2 ? 0x800 : 0x10000;
    if (ponto < minimo || ponto > 0x10ffff || (ponto >= 0xd800 && ponto <= 0xdfff)) return null;
    saida += String.fromCodePoint(ponto);
    i += extra + 1;
  }
  return saida;
}

function decodificarWindows1252(b: Uint8Array): string {
  let saida = '';
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    saida += CP1252_ALTO[c] ?? String.fromCharCode(c);
  }
  return saida;
}

/** Decodifica os bytes do arquivo: UTF-8 se válido, senão Windows-1252. Remove o BOM. */
export function decodificarBytes(bytes: Uint8Array): string {
  let b = bytes;
  if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) b = b.subarray(3);
  return decodificarUtf8Estrito(b) ?? decodificarWindows1252(b);
}

// --- Texto para tabela ------------------------------------------------------

export interface RegistroCsv {
  /** Linha física do arquivo onde o registro começa (1 = primeira). */
  linha: number;
  celulas: string[];
}

/** Descobre o separador olhando só a primeira linha não vazia, fora de aspas. */
export function detectarSeparador(texto: string): ',' | ';' | '\t' {
  let pontoVirgula = 0;
  let virgula = 0;
  let tab = 0;
  let aspas = false;
  let temConteudo = false;
  for (const ch of texto) {
    if (ch === '"') {
      aspas = !aspas;
      temConteudo = true;
    } else if (!aspas) {
      if (ch === '\n' || ch === '\r') {
        if (temConteudo) break;
        continue;
      }
      temConteudo = true;
      if (ch === ';') pontoVirgula++;
      else if (ch === ',') virgula++;
      else if (ch === '\t') tab++;
    }
  }
  if (pontoVirgula > 0 && pontoVirgula >= virgula) return ';';
  if (virgula > 0) return ',';
  if (tab > 0) return '\t';
  return ',';
}

/** Lê o CSV em registros. Trata aspas, "" escapado, quebra de linha dentro de campo e linhas vazias. */
export function lerCsv(textoBruto: string): RegistroCsv[] {
  const texto = textoBruto.replace(/^﻿/, '');
  const sep = detectarSeparador(texto);
  const registros: RegistroCsv[] = [];
  let celulas: string[] = [];
  let campo = '';
  let aspas = false;
  let linhaAtual = 1;
  let linhaInicio = 1;

  const fecharCampo = () => {
    celulas.push(campo);
    campo = '';
  };
  const fecharRegistro = () => {
    fecharCampo();
    if (!celulas.every((c) => c.trim() === '')) registros.push({ linha: linhaInicio, celulas });
    celulas = [];
  };

  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (aspas) {
      if (ch === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++; }
        else aspas = false;
      } else {
        if (ch === '\n') linhaAtual++;
        campo += ch;
      }
      continue;
    }
    if (ch === '"' && campo === '') { aspas = true; continue; }
    if (ch === sep) { fecharCampo(); continue; }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && texto[i + 1] === '\n') i++;
      fecharRegistro();
      linhaAtual++;
      linhaInicio = linhaAtual;
      continue;
    }
    campo += ch;
  }
  if (campo !== '' || celulas.length > 0) fecharRegistro();
  return registros;
}

// --- Tabela para itens ------------------------------------------------------

export type CampoCsv = 'item' | 'quantidade' | 'unidade' | 'categoria' | 'preco' | 'rede' | 'observacao';

const APELIDOS_CABECALHO: Record<CampoCsv, string[]> = {
  item: ['item', 'itens', 'produto', 'nome', 'descricao'],
  quantidade: ['quantidade', 'qtd', 'qtde', 'quant', 'qte'],
  unidade: ['unidade', 'un', 'unid', 'medida'],
  categoria: ['categoria', 'corredor', 'categoria(corredor)', 'secao', 'setor'],
  preco: ['preco', 'valor', 'preco(r$)'],
  rede: ['rede', 'mercado', 'loja', 'supermercado'],
  observacao: ['observacao', 'observacoes', 'obs', 'nota', 'notas'],
};

function chaveCabecalho(celula: string): string {
  return normalizarTexto(celula).replace(/\s+/g, '');
}

export interface ItemImportado {
  product: string;
  quantity: number;
  unit: ShoppingUnit;
  aisle: ShoppingAisle;
  priceCents: number | null;
  rede: string | null;
  observacao: string | null;
}

export interface LinhaImportada {
  /** Linha no arquivo (1 = primeira). */
  linha: number;
  item?: ItemImportado;
  erro?: string;
  aviso?: string;
}

export interface ResultadoLeitura {
  linhas: LinhaImportada[];
  temCabecalho: boolean;
  /** Erro que impede a importação toda (arquivo vazio, 501 linhas, sem coluna Item). */
  erroGeral?: string;
}

const ALIAS_UNIDADE: Record<string, ShoppingUnit> = {
  un: 'un', und: 'un', unid: 'un', unidade: 'un', unidades: 'un',
  kg: 'kg', quilo: 'kg', quilos: 'kg',
  g: 'g', grama: 'g', gramas: 'g',
  l: 'L', lt: 'L', litro: 'L', litros: 'L',
  ml: 'ml',
  pacote: 'pacote', pacotes: 'pacote', pct: 'pacote',
  caixa: 'caixa', caixas: 'caixa', cx: 'caixa',
};

/** Quantidade com vírgula ou ponto decimal. Vazio vale 1. Devolve undefined se inválida. */
export function parseQuantidade(bruto: string): number | undefined {
  const t = bruto.replace(/[\s ]/g, '');
  if (t === '') return 1;
  if (!/^[0-9]+([.,][0-9]{1,3})?$/.test(t)) return undefined;
  const n = Number(t.replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0 || n > 100000) return undefined;
  return n;
}

/** Remove a aspa simples que o export coloca antes de = + - @. */
function desneutralizar(texto: string): string {
  return /^'[=+\-@]/.test(texto) ? texto.slice(1) : texto;
}

/** Transforma texto de CSV (já decodificado) em linhas validadas. */
export function interpretarCsv(texto: string): ResultadoLeitura {
  const registros = lerCsv(texto);
  if (registros.length === 0) {
    return { linhas: [], temCabecalho: false, erroGeral: 'O arquivo está vazio. Baixe o modelo para ver o formato.' };
  }

  // Cabeçalho: a primeira linha só vale se tiver pelo menos uma coluna conhecida.
  const mapa: Partial<Record<CampoCsv, number>> = {};
  registros[0].celulas.forEach((celula, idx) => {
    const chave = chaveCabecalho(celula);
    (Object.keys(APELIDOS_CABECALHO) as CampoCsv[]).forEach((campo) => {
      if (mapa[campo] === undefined && APELIDOS_CABECALHO[campo].includes(chave)) mapa[campo] = idx;
    });
  });
  const temCabecalho = Object.keys(mapa).length > 0;
  if (temCabecalho && mapa.item === undefined) {
    return { linhas: [], temCabecalho, erroGeral: 'Não achei a coluna "Item" no cabeçalho. Ela é obrigatória.' };
  }
  if (!temCabecalho) mapa.item = 0;

  const dados = temCabecalho ? registros.slice(1) : registros;
  if (dados.length === 0) {
    return { linhas: [], temCabecalho, erroGeral: 'O arquivo tem só o cabeçalho, sem nenhum item.' };
  }
  if (dados.length > LIMITE_LINHAS) {
    return {
      linhas: [],
      temCabecalho,
      erroGeral: `O arquivo tem ${dados.length} itens e o máximo é ${LIMITE_LINHAS}. Divida em arquivos menores.`,
    };
  }

  const pegar = (r: RegistroCsv, campo: CampoCsv): string => {
    const idx = mapa[campo];
    return idx === undefined ? '' : desneutralizar((r.celulas[idx] ?? '').trim());
  };

  const linhas: LinhaImportada[] = dados.map((r) => {
    const n = r.linha;
    const nome = pegar(r, 'item').replace(/\s+/g, ' ');
    if (!nome) return { linha: n, erro: `linha ${n}: falta o nome do item` };
    if (nome.length > 200) return { linha: n, erro: `linha ${n}: nome do item muito longo (máximo 200 letras)` };

    const quantity = parseQuantidade(pegar(r, 'quantidade'));
    if (quantity === undefined) return { linha: n, erro: `linha ${n}: quantidade inválida` };

    const unidadeBruta = pegar(r, 'unidade');
    let unit: ShoppingUnit = 'un';
    if (unidadeBruta) {
      const u = ALIAS_UNIDADE[normalizarTexto(unidadeBruta).replace(/\./g, '')];
      if (!u) {
        return { linha: n, erro: `linha ${n}: unidade "${unidadeBruta.slice(0, 20)}" não reconhecida (use un, kg, g, L, ml, pacote ou caixa)` };
      }
      unit = u;
    }

    const priceCents = parsePrecoCentavos(pegar(r, 'preco'));
    if (priceCents === undefined) return { linha: n, erro: `linha ${n}: preço inválido` };

    const corredorBruto = pegar(r, 'categoria');
    let aisle: ShoppingAisle = 'Outros';
    let aviso: string | undefined;
    if (corredorBruto) {
      const achado = CORREDORES.find((c) => normalizarTexto(c) === normalizarTexto(corredorBruto));
      if (achado) aisle = achado;
      else aviso = `categoria "${corredorBruto.slice(0, 30)}" desconhecida, vai para Outros`;
    }

    const rede = pegar(r, 'rede').slice(0, 100) || null;
    const observacao = pegar(r, 'observacao').slice(0, 300) || null;

    return { linha: n, item: { product: nome, quantity, unit, aisle, priceCents, rede, observacao }, aviso };
  });

  return { linhas, temCabecalho };
}

// --- Duplicados -------------------------------------------------------------

export interface ItemExistente {
  id: string;
  product: string;
  unit: ShoppingUnit;
  quantity: number;
}

export interface LinhaComDuplicado extends LinhaImportada {
  /** Item da lista atual com o mesmo nome (sem acento e maiúscula). */
  duplicadoDe?: ItemExistente;
  /** Mesmo nome já apareceu antes no próprio arquivo. */
  repetidoNoArquivo?: boolean;
}

export function detectarDuplicados(linhas: LinhaImportada[], existentes: ItemExistente[]): LinhaComDuplicado[] {
  const porNome = new Map<string, ItemExistente>();
  for (const e of existentes) {
    const chave = normalizarTexto(e.product);
    if (!porNome.has(chave)) porNome.set(chave, e);
  }
  const vistos = new Set<string>();
  return linhas.map((l) => {
    if (!l.item) return l;
    const chave = normalizarTexto(l.item.product);
    const repetido = vistos.has(chave);
    vistos.add(chave);
    return { ...l, duplicadoDe: porNome.get(chave), repetidoNoArquivo: repetido || undefined };
  });
}

export type EscolhaDuplicado = 'somar' | 'ignorar' | 'adicionar';

export interface PlanoImportacao {
  criar: ItemImportado[];
  somar: { id: string; quantidadeNova: number }[];
  ignorados: number;
  comErro: number;
}

/** Aplica a escolha para os duplicados e separa o que será criado, somado e ignorado. */
export function planejarImportacao(linhas: LinhaComDuplicado[], escolha: EscolhaDuplicado): PlanoImportacao {
  const plano: PlanoImportacao = { criar: [], somar: [], ignorados: 0, comErro: 0 };
  const somados = new Map<string, number>();
  for (const l of linhas) {
    if (!l.item) { plano.comErro++; continue; }
    const dup = l.duplicadoDe;
    if (!dup) { plano.criar.push(l.item); continue; }
    if (escolha === 'ignorar') { plano.ignorados++; continue; }
    if (escolha === 'somar' && dup.unit === l.item.unit) {
      somados.set(dup.id, (somados.get(dup.id) ?? dup.quantity) + l.item.quantity);
      continue;
    }
    plano.criar.push(l.item); // 'adicionar', ou unidades diferentes (não dá para somar)
  }
  somados.forEach((q, id) => plano.somar.push({ id, quantidadeNova: Math.round(q * 1000) / 1000 }));
  return plano;
}

// --- Exportar ---------------------------------------------------------------

export const CABECALHO_MODELO = ['Item', 'Quantidade', 'Unidade', 'Categoria', 'Preço', 'Rede', 'Observação'];

/** Células que começam com = + - @ viram texto: prefixo ' (injeção de fórmula no Excel). */
export function neutralizarCelula(texto: string): string {
  return /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
}

function campoCsv(texto: string): string {
  return /[";\r\n,]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export interface ItemParaExportar {
  product: string;
  quantity: number;
  unit: string;
  aisle: string;
  priceCents: number | null;
  rede: string | null;
  observacao: string | null;
}

/** Gera o CSV (separador ;, BOM para o Excel abrir os acentos) no mesmo formato que a importação lê. */
export function gerarCsv(itens: ItemParaExportar[]): string {
  const linhas = [CABECALHO_MODELO.map(campoCsv).join(';')];
  for (const i of itens) {
    linhas.push(
      [
        neutralizarCelula(i.product),
        String(i.quantity).replace('.', ','),
        i.unit,
        i.aisle,
        i.priceCents == null ? '' : centavosParaTexto(i.priceCents),
        neutralizarCelula(i.rede ?? ''),
        neutralizarCelula(i.observacao ?? ''),
      ]
        .map(campoCsv)
        .join(';')
    );
  }
  return '﻿' + linhas.join('\r\n') + '\r\n';
}

export function gerarModeloCsv(): string {
  return gerarCsv([
    { product: 'Arroz integral', quantity: 2, unit: 'kg', aisle: 'Grãos', priceCents: 1290, rede: 'Sonda', observacao: 'tipo 1' },
    { product: 'Leite', quantity: 6, unit: 'L', aisle: 'Frios', priceCents: 549, rede: null, observacao: null },
    { product: 'Sabão em pó', quantity: 1, unit: 'caixa', aisle: 'Limpeza', priceCents: null, rede: null, observacao: 'marca preferida' },
  ]);
}
