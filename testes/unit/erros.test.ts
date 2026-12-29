import { describe, expect, it, vi, beforeEach } from 'vitest';

// O aviso na tela usa react-native, que não roda no Node: troca por um espião.
const showAlert = vi.fn();
vi.mock('@/utils/alert', () => ({ showAlert: (...args: unknown[]) => showAlert(...args) }));

import { avisarErro, classificarErro, codigoDoErro, registrarErro } from '@/utils/erros';
import { withTimeout } from '@/utils/withTimeout';

describe('classificarErro', () => {
  it('reconhece permissão negada do Firestore', () => {
    expect(classificarErro({ code: 'permission-denied' }).tipo).toBe('permissao');
    expect(classificarErro({ code: 'firestore/permission-denied' }).codigo).toBe('permission-denied');
  });

  it('separa sem conexão de tempo esgotado', () => {
    expect(classificarErro({ code: 'unavailable' }).tipo).toBe('conexao');
    expect(classificarErro({ code: 'timeout' }).tipo).toBe('demorou');
    expect(classificarErro({ code: 'deadline-exceeded' }).tipo).toBe('demorou');
  });

  it('cai em "outro" para qualquer coisa estranha, sem quebrar', () => {
    expect(classificarErro(null).tipo).toBe('outro');
    expect(classificarErro('texto').codigo).toBe('desconhecido');
    expect(codigoDoErro({ code: 42 })).toBe('desconhecido');
  });
});

describe('registrarErro', () => {
  beforeEach(() => {
    showAlert.mockClear();
  });

  it('loga só prefixo, etapa, tipo e código (nada da mensagem original)', () => {
    const espiao = vi.spyOn(console, 'error').mockImplementation(() => {});
    registrarErro('[TESTE]', 'salvar', { code: 'permission-denied', message: 'users/amanda tem PIN 1234' });
    expect(espiao).toHaveBeenCalledTimes(1);
    const [prefixo, json] = espiao.mock.calls[0];
    expect(prefixo).toBe('[TESTE]');
    expect(JSON.parse(json as string)).toEqual({ etapa: 'salvar', tipo: 'permissao', codigo: 'permission-denied' });
    expect(String(json)).not.toContain('amanda');
    espiao.mockRestore();
  });

  it('avisarErro mostra a mensagem amigável com o código', () => {
    const espiao = vi.spyOn(console, 'error').mockImplementation(() => {});
    avisarErro('[TESTE]', 'excluir', { code: 'unavailable' });
    expect(showAlert).toHaveBeenCalledTimes(1);
    expect(showAlert.mock.calls[0][1]).toContain('código: unavailable');
    espiao.mockRestore();
  });
});

describe('withTimeout', () => {
  it('rejeita com code=timeout quando a promessa nunca responde', async () => {
    vi.useFakeTimers();
    const p = withTimeout(new Promise(() => {}), 10000);
    vi.advanceTimersByTime(10000);
    await expect(p).rejects.toMatchObject({ code: 'timeout' });
    vi.useRealTimers();
  });
});
