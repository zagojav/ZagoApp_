import { describe, expect, it } from 'vitest';
import { agruparPorRede, sugerirMaisBarata, textoParaCompartilhar, totaisDaLista, urlBuscaRede, urlWhatsapp } from './redes';
import { textoDoErro, traduzirErro } from './erros';

const reg = (market: string, priceCents: number, quando: number, unit = 'kg', quantity = 1) => ({
  productKey: 'arroz', market, priceCents, quantity, unit, quando,
});

describe('preço por rede', () => {
  it('sugere a rede mais barata usando o preço mais recente de cada uma', () => {
    const s = sugerirMaisBarata(
      [reg('Sonda', 900, 1), reg('Sonda', 1500, 5), reg('Assaí', 1100, 2), reg('Assaí', 1200, 3)],
      'arroz',
      'kg'
    );
    // Sonda subiu para 1500; o último do Assaí é 1200.
    expect(s).toMatchObject({ rede: 'Assaí', precoUnitarioCentavos: 1200 });
  });
  it('compara por unidade e ignora unidade diferente ou produto diferente', () => {
    expect(sugerirMaisBarata([reg('Sonda', 1000, 1, 'kg', 2)], 'arroz', 'kg')?.precoUnitarioCentavos).toBe(500);
    expect(sugerirMaisBarata([reg('Sonda', 1000, 1, 'un')], 'arroz', 'kg')).toBeNull();
    expect(sugerirMaisBarata([reg('Sonda', 1000, 1)], 'feijao', 'kg')).toBeNull();
  });
  it('agrupa por rede com "sem rede" por último', () => {
    const g = agruparPorRede([
      { targetMarket: null }, { targetMarket: 'Sonda' }, { targetMarket: 'Assaí' }, { targetMarket: 'Sonda' },
    ]);
    expect(g.map((x) => x.rede)).toEqual(['Assaí', 'Sonda', 'Sem rede definida']);
    expect(g[1].itens).toHaveLength(2);
  });
  it('monta URLs de busca e de WhatsApp', () => {
    expect(urlBuscaRede('Assaí', 'arroz 5kg')).toContain('site%3Aassai.com.br');
    expect(urlBuscaRede('Outra Rede', 'leite')).toContain('Outra%20Rede');
    expect(urlWhatsapp('a b\nc')).toBe('https://wa.me/?text=a%20b%0Ac');
  });
});

describe('texto da lista', () => {
  const itens = [
    { product: 'Arroz', quantity: 2, unit: 'kg', aisle: 'Grãos', targetMarket: 'Sonda', priceCents: 1290, collected: false },
    { product: 'Leite', quantity: 1.5, unit: 'L', aisle: 'Frios', targetMarket: null, priceCents: null, collected: false },
    { product: 'Sal', quantity: 1, unit: 'un', aisle: 'Grãos', targetMarket: null, priceCents: 300, collected: true },
  ];
  it('lista só o que falta, por corredor, com total estimado', () => {
    const t = textoParaCompartilhar('Mercado', itens);
    expect(t).toContain('Mercado (2 itens)');
    expect(t).toContain('- Arroz: 2 kg (Sonda)');
    expect(t).toContain('- Leite: 1,5 L');
    expect(t).not.toContain('Sal');
    expect(t).toContain('Total estimado: R$ 25,80 (1 sem preço)');
  });
  it('totais', () => {
    expect(totaisDaLista(itens)).toEqual({ totalCentavos: 2880, semPreco: 1 });
  });
});

describe('erros amigáveis', () => {
  it('traduz por tipo e mantém o código', () => {
    expect(traduzirErro({ code: 'permission-denied' }).tipo).toBe('sem-permissao');
    expect(traduzirErro({ code: 'firestore/unavailable' }).tipo).toBe('sem-conexao');
    expect(traduzirErro({ code: 'timeout' }).tipo).toBe('tempo-esgotado');
    expect(textoDoErro(traduzirErro(new Error('x')))).toContain('(erro)');
  });
});
