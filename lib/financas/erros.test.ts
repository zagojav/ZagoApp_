import { describe, expect, it } from 'vitest';
import { traduzirErro, formatarErroFin } from './erros';

describe('traduzirErro', () => {
  it('fala em "carregar" para erro de leitura e "salvar" para erro de escrita, com o mesmo código', () => {
    const leitura = traduzirErro({ code: 'failed-precondition' }, 'leitura');
    const escrita = traduzirErro({ code: 'failed-precondition' }, 'escrita');
    expect(leitura.mensagem).toContain('carregar');
    expect(leitura.mensagem).not.toContain('salvar');
    expect(escrita.mensagem).toContain('salvar');
    expect(escrita.mensagem).not.toContain('carregar');
    expect(leitura.codigo).toBe('F06');
    expect(escrita.codigo).toBe('F06');
  });

  it('sem operação informada, assume escrita (compatível com o uso em lançar/editar/excluir)', () => {
    expect(traduzirErro({ code: 'failed-precondition' }).mensagem).toContain('salvar');
  });

  it('erro desconhecido também respeita a operação', () => {
    expect(traduzirErro({ code: 'algo-novo' }, 'leitura').mensagem).toContain('carregar');
    expect(traduzirErro({ code: 'algo-novo' }, 'escrita').mensagem).toContain('salvar');
  });

  it('formatarErroFin mostra o código pequeno e o código real do Firebase', () => {
    const erro = traduzirErro({ code: 'failed-precondition' }, 'leitura');
    expect(formatarErroFin(erro)).toBe('Não foi possível carregar agora. Tente de novo em instantes. (F06 · failed-precondition)');
  });
});
