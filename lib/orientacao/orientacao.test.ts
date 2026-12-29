import { describe, expect, it } from 'vitest';
import {
  assinaturaDoAviso, avisoDispensado, calcularProgresso, chaveTour, deveMostrarNovidades, filtrarAjuda, textoDoAviso,
  type EntradaProgresso, type TopicoAjuda,
} from './orientacao';

const base: EntradaProgresso = { entrouComPin: true, temFoto: false, criouAfazer: false, criouItemDeLista: false, financasDisponivel: false, fezLancamento: false };

describe('progresso do Começar aqui', () => {
  it('quem acabou de entrar tem o passo do PIN feito e Finanças em breve fora da conta', () => {
    const p = calcularProgresso(base);
    expect(p.total).toBe(4);
    expect(p.feitos).toBe(1);
    expect(p.percentual).toBe(25);
    expect(p.passos.find((x) => x.id === 'lancamento')).toMatchObject({ desativado: true, feito: false });
    expect(p.completo).toBe(false);
  });
  it('completa sem Finanças quando os 4 passos disponíveis estão feitos', () => {
    const p = calcularProgresso({ ...base, temFoto: true, criouAfazer: true, criouItemDeLista: true, fezLancamento: true });
    expect(p.completo).toBe(true);
    expect(p.percentual).toBe(100);
    // Lançamento não conta enquanto o módulo não existe.
    expect(p.passos.find((x) => x.id === 'lancamento')?.feito).toBe(false);
  });
  it('com Finanças o quinto passo passa a contar', () => {
    const p = calcularProgresso({ ...base, financasDisponivel: true, temFoto: true, criouAfazer: true, criouItemDeLista: true });
    expect(p.total).toBe(5);
    expect(p.percentual).toBe(80);
    expect(calcularProgresso({ ...base, financasDisponivel: true, temFoto: true, criouAfazer: true, criouItemDeLista: true, fezLancamento: true }).completo).toBe(true);
  });
});

const topicos: TopicoAjuda[] = [
  { id: 'a', titulo: 'Trocar o PIN', resumo: 'Mude sua senha', passos: ['Abra Configurações'], sinonimos: ['senha'] },
  { id: 'b', titulo: 'Foto', resumo: 'Escolha a foto', passos: ['Toque na bolinha'] },
];

describe('ajuda', () => {
  it('filtra sem acento nem maiúscula e aceita sinônimos', () => {
    expect(filtrarAjuda(topicos, 'CONFIGURACOES').map((t) => t.id)).toEqual(['a']);
    expect(filtrarAjuda(topicos, 'senha').map((t) => t.id)).toEqual(['a']);
    expect(filtrarAjuda(topicos, 'bolinha foto').map((t) => t.id)).toEqual(['b']);
    expect(filtrarAjuda(topicos, 'xyz')).toEqual([]);
  });
  it('busca vazia mostra tudo', () => {
    expect(filtrarAjuda(topicos, '  ')).toHaveLength(2);
  });
});

describe('novidades e avisos', () => {
  it('mostra uma vez por versão', () => {
    expect(deveMostrarNovidades(null, '2026.12.1')).toBe(true);
    expect(deveMostrarNovidades('2026.11.0', '2026.12.1')).toBe(true);
    expect(deveMostrarNovidades('2026.12.1', '2026.12.1')).toBe(false);
  });
  it('chaves são por perfil', () => {
    expect(chaveTour('amanda', 'pets')).not.toBe(chaveTour('lucas', 'pets'));
  });
  it('aviso dispensado volta no outro dia e com lembrete novo', () => {
    const hoje = assinaturaDoAviso('29/12/2026', ['b', 'a']);
    expect(hoje).toBe(assinaturaDoAviso('29/12/2026', ['a', 'b']));
    expect(avisoDispensado(hoje, hoje)).toBe(true);
    expect(avisoDispensado(hoje, assinaturaDoAviso('30/12/2026', ['a', 'b']))).toBe(false);
    expect(avisoDispensado(hoje, assinaturaDoAviso('29/12/2026', ['a', 'b', 'c']))).toBe(false);
    expect(avisoDispensado(null, hoje)).toBe(false);
  });
  it('texto do aviso concorda no singular e plural', () => {
    expect(textoDoAviso(1, 0)).toBe('1 lembrete atrasado');
    expect(textoDoAviso(2, 1)).toBe('2 lembretes atrasados e 1 lembrete para hoje');
  });
});
