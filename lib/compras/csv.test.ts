import { describe, expect, it } from 'vitest';
import {
  decodificarBytes,
  detectarDuplicados,
  gerarCsv,
  gerarModeloCsv,
  interpretarCsv,
  lerCsv,
  neutralizarCelula,
  planejarImportacao,
} from './csv';
import { formatarCentavos, parsePrecoCentavos, totalDoItemCentavos } from './dinheiro';

describe('preço em centavos', () => {
  it.each([
    ['12,90', 1290],
    ['12.90', 1290],
    ['R$ 1.234,56', 123456],
    ['  R$12,9 ', 1290],
    ['1.234', 123400],
    ['1,234.50', 123450],
    ['7', 700],
    ['0,05', 5],
  ])('%s -> %s', (entrada, esperado) => {
    expect(parsePrecoCentavos(entrada)).toBe(esperado);
  });
  it('vazio é null e inválido é undefined', () => {
    expect(parsePrecoCentavos('  ')).toBeNull();
    expect(parsePrecoCentavos('abc')).toBeUndefined();
    expect(parsePrecoCentavos('-3,00')).toBeUndefined();
    expect(parsePrecoCentavos('1,234')).toBeUndefined();
    expect(parsePrecoCentavos('12,345,67')).toBeUndefined();
  });
  it('formata e soma sem float', () => {
    expect(formatarCentavos(123456)).toBe('R$ 1.234,56');
    expect(formatarCentavos(5)).toBe('R$ 0,05');
    expect(totalDoItemCentavos(1290, 1.5)).toBe(1935);
    expect(totalDoItemCentavos(null, 3)).toBe(0);
  });
});

describe('leitura do CSV', () => {
  it('separador vírgula', () => {
    const r = interpretarCsv('Item,Quantidade,Unidade\nArroz,2,kg\nFeijão,1,kg');
    expect(r.linhas.map((l) => l.item?.product)).toEqual(['Arroz', 'Feijão']);
    expect(r.linhas[0].item?.quantity).toBe(2);
    expect(r.linhas[0].item?.unit).toBe('kg');
  });

  it('separador ponto e vírgula com preço de vírgula decimal', () => {
    const r = interpretarCsv('Item;Quantidade;Preço\nArroz;1,5;12,90\nLeite;6;R$ 1.234,56');
    expect(r.linhas[0].item?.quantity).toBe(1.5);
    expect(r.linhas[0].item?.priceCents).toBe(1290);
    expect(r.linhas[1].item?.priceCents).toBe(123456);
  });

  it('aspas com quebra de linha e aspas escapadas dentro do campo', () => {
    const r = interpretarCsv('Item;Observação\n"Queijo;\nfatiado";"marca ""X"""\nPão;');
    expect(r.linhas).toHaveLength(2);
    expect(r.linhas[0].item?.product).toBe('Queijo; fatiado');
    expect(r.linhas[0].item?.observacao).toBe('marca "X"');
    // A linha do "Pão" é a 4 do arquivo (a quebra dentro das aspas conta).
    expect(r.linhas[1].linha).toBe(4);
  });

  it('acentos em Windows-1252 e em UTF-8 com BOM', () => {
    const texto = 'Item;Categoria\nFeijão;Grãos\nAçúcar;Grãos\n';
    const cp1252 = new Uint8Array(Array.from(texto, (c) => {
      const mapa: Record<string, number> = { 'ã': 0xe3, 'ç': 0xe7, 'ú': 0xfa };
      return mapa[c] ?? c.charCodeAt(0);
    }));
    expect(decodificarBytes(cp1252)).toBe(texto);

    const utf8 = new TextEncoder().encode(texto);
    const comBom = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8]);
    expect(decodificarBytes(comBom)).toBe(texto);
    expect(interpretarCsv(decodificarBytes(cp1252)).linhas[0].item?.aisle).toBe('Grãos');
  });

  it('ignora linhas vazias', () => {
    const r = interpretarCsv('Item\n\nArroz\n\n   \n,,\nFeijão\n');
    expect(r.linhas.map((l) => l.item?.product)).toEqual(['Arroz', 'Feijão']);
  });

  it('sem cabeçalho, a primeira coluna é o item', () => {
    const r = interpretarCsv('Arroz\nFeijão');
    expect(r.temCabecalho).toBe(false);
    expect(r.linhas.map((l) => l.item?.product)).toEqual(['Arroz', 'Feijão']);
    expect(r.linhas[0].item?.quantity).toBe(1);
    expect(r.linhas[0].item?.unit).toBe('un');
  });

  it('cabeçalho ignora maiúsculas, acentos e espaços e aceita colunas fora de ordem', () => {
    const r = interpretarCsv(' PREÇO ; ítem ; Observacão \n9,90;Café;forte');
    expect(r.temCabecalho).toBe(true);
    expect(r.linhas[0].item).toMatchObject({ product: 'Café', priceCents: 990, observacao: 'forte' });
  });

  it('erros por linha em pt-BR', () => {
    const r = interpretarCsv('Item;Quantidade;Preço\nArroz;1;abc\n;2;1,00\nFeijão;zero;1,00');
    expect(r.linhas[0].erro).toBe('linha 2: preço inválido');
    expect(r.linhas[1].erro).toBe('linha 3: falta o nome do item');
    expect(r.linhas[2].erro).toBe('linha 4: quantidade inválida');
  });

  it('categoria desconhecida cai em Outros com aviso', () => {
    const r = interpretarCsv('Item;Categoria\nPilha;Eletrônicos\nAlface;hortifruti');
    expect(r.linhas[0].item?.aisle).toBe('Outros');
    expect(r.linhas[0].aviso).toContain('Outros');
    expect(r.linhas[1].item?.aisle).toBe('Hortifruti');
  });

  it('cabeçalho sem a coluna Item é erro geral', () => {
    expect(interpretarCsv('Quantidade;Preço\n1;2').erroGeral).toContain('Item');
  });

  it('arquivo vazio é erro geral', () => {
    expect(interpretarCsv('  \n\n').erroGeral).toBeDefined();
  });

  it('500 linhas passam e 501 dão erro claro', () => {
    const gerar = (n: number) => 'Item\n' + Array.from({ length: n }, (_, i) => `Produto ${i}`).join('\n');
    const ok = interpretarCsv(gerar(500));
    expect(ok.erroGeral).toBeUndefined();
    expect(ok.linhas).toHaveLength(500);
    const demais = interpretarCsv(gerar(501));
    expect(demais.erroGeral).toContain('501');
    expect(demais.erroGeral).toContain('500');
    expect(demais.linhas).toHaveLength(0);
  });
});

describe('duplicados', () => {
  const existentes = [{ id: 'a1', product: 'Açúcar', unit: 'kg' as const, quantity: 1 }];

  it('compara sem acento e sem diferença de maiúscula', () => {
    const { linhas } = interpretarCsv('Item;Quantidade;Unidade\nACUCAR;2;kg\nSal;1;kg\nsal;1;kg');
    const r = detectarDuplicados(linhas, existentes);
    expect(r[0].duplicadoDe?.id).toBe('a1');
    expect(r[1].duplicadoDe).toBeUndefined();
    expect(r[2].repetidoNoArquivo).toBe(true);
  });

  it('planeja somar, ignorar e adicionar', () => {
    const { linhas } = interpretarCsv('Item;Quantidade;Unidade\nacucar;2;kg\nSal;1;kg\nX;;\n;1');
    const marcadas = detectarDuplicados(linhas, existentes);
    const somar = planejarImportacao(marcadas, 'somar');
    expect(somar.somar).toEqual([{ id: 'a1', quantidadeNova: 3 }]);
    expect(somar.criar).toHaveLength(2);
    expect(somar.comErro).toBe(1);
    const ignorar = planejarImportacao(marcadas, 'ignorar');
    expect(ignorar.ignorados).toBe(1);
    expect(ignorar.somar).toHaveLength(0);
    const adicionar = planejarImportacao(marcadas, 'adicionar');
    expect(adicionar.criar).toHaveLength(3);
  });

  it('unidade diferente não soma, adiciona', () => {
    const { linhas } = interpretarCsv('Item;Quantidade;Unidade\nacucar;2;pacote');
    const plano = planejarImportacao(detectarDuplicados(linhas, existentes), 'somar');
    expect(plano.somar).toHaveLength(0);
    expect(plano.criar).toHaveLength(1);
  });
});

describe('exportar', () => {
  it('neutraliza células que começam com = + - @', () => {
    for (const c of ['=SOMA(A1)', '+1', '-2', '@x']) expect(neutralizarCelula(c)).toBe(`'${c}`);
    expect(neutralizarCelula('Arroz')).toBe('Arroz');
  });

  it('ida e volta mantém os dados, inclusive célula neutralizada', () => {
    const itens = [
      { product: '=1+1', quantity: 1.5, unit: 'kg', aisle: 'Grãos', priceCents: 1290, rede: 'Sonda', observacao: 'a;b "c"\nd' },
      { product: 'Leite', quantity: 6, unit: 'L', aisle: 'Frios', priceCents: null, rede: null, observacao: null },
    ];
    const csv = gerarCsv(itens);
    expect(csv).toContain("'=1+1");
    const volta = interpretarCsv(csv).linhas.map((l) => l.item);
    expect(volta[0]).toMatchObject({ product: '=1+1', quantity: 1.5, unit: 'kg', aisle: 'Grãos', priceCents: 1290, rede: 'Sonda', observacao: 'a;b "c"\nd' });
    expect(volta[1]).toMatchObject({ product: 'Leite', quantity: 6, unit: 'L', priceCents: null });
  });

  it('o modelo tem cabeçalho e 3 exemplos e é lido sem erro', () => {
    const modelo = gerarModeloCsv();
    expect(lerCsv(modelo)).toHaveLength(4);
    const r = interpretarCsv(modelo);
    expect(r.linhas.every((l) => l.item && !l.erro)).toBe(true);
  });
});
