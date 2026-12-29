import { describe, expect, it } from 'vitest';
import { buscar, montarIndice, normalizar, type ItemBusca } from './busca';

const item = (id: string, titulo: string, detalhe = ''): ItemBusca => ({ id, tipo: 'compra', titulo, detalhe, rota: '/x' });

describe('busca global', () => {
  it('ignora acento e maiúscula', () => {
    expect(normalizar('  Pão   de AÇÚCAR ')).toBe('pao de acucar');
    const r = buscar([item('1', 'Pão de Açúcar'), item('2', 'Leite')], 'PAO');
    expect(r.map((x) => x.id)).toEqual(['1']);
  });
  it('consulta vazia não devolve nada', () => {
    expect(buscar([item('1', 'Leite')], '   ')).toEqual([]);
  });
  it('exige todas as palavras, em qualquer ordem, no título ou no detalhe', () => {
    const itens = [item('1', 'Ração', 'Arya · 10/12'), item('2', 'Ração do Nico', 'Nico')];
    expect(buscar(itens, 'arya racao').map((x) => x.id)).toEqual(['1']);
    expect(buscar(itens, 'racao nico').map((x) => x.id)).toEqual(['2']);
  });
  it('quem começa pela consulta vem primeiro', () => {
    const r = buscar([item('1', 'Molho de tomate'), item('2', 'Tomate'), item('3', 'Extrato de tomate')], 'tomate');
    expect(r.map((x) => x.id)).toEqual(['2', '1', '3']);
  });
  it('respeita o limite', () => {
    const muitos = Array.from({ length: 100 }, (_, i) => item(String(i), `Leite ${i}`));
    expect(buscar(muitos, 'leite', 10)).toHaveLength(10);
  });
  it('monta o índice de todas as fontes e só inclui Finanças se vier dado', () => {
    const base = {
      afazeres: [{ id: 'a', title: 'Lavar o carro', assignedTo: 'amanda' }, { id: 'b', title: 'Regar', assignedTo: null }],
      itensCompras: [{ id: 'c', product: 'Arroz', collected: false }],
      pets: [{ id: 'p', name: 'Arya', notes: [{ id: 'n', subject: 'Vacina', date: '10/01' }] }, { id: 'q', name: 'Nico' }],
      lembretes: [{ id: 'l', subject: 'Dentista', date: '05/01', completed: false }],
      tarefas: [{ id: 't', title: 'Ligar', completed: true }],
      nomeDaPessoa: (id: string) => (id === 'amanda' ? 'Amanda' : id),
      rotaInicio: '/(home)/inicio',
    };
    const sem = montarIndice(base);
    expect(sem.map((x) => x.tipo)).toEqual(['afazer', 'afazer', 'compra', 'pet', 'pet', 'pet', 'lembrete', 'tarefa']);
    expect(sem[0].detalhe).toBe('Amanda');
    expect(sem[1].detalhe).toBe('Sem responsável');
    expect(sem.some((x) => x.tipo === 'lancamento')).toBe(false);
    const com = montarIndice({ ...base, lancamentos: [{ id: 'x', descricao: 'Luz' }] });
    expect(com.at(-1)?.tipo).toBe('lancamento');
    expect(buscar(sem, 'vacina arya')[0].rota).toBe('/(home)/pets');
  });
});
