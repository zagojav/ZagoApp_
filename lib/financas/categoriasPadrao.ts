// Categorias criadas na primeira vez que a pessoa abre as Finanças.
import type { Categoria } from './tipos';

type Base = Omit<Categoria, 'usos' | 'arquivada' | 'ordem'>;

// Os ids são fixos de propósito: o orçamento e os métodos de planejamento
// apontam para eles, e criar duas vezes não duplica nada.
export const CATEGORIAS_PADRAO: Base[] = [
  { id: 'salario', nome: 'Salário', icone: '💼', tipo: 'receita', grupo: 'renda' },
  { id: 'extra', nome: 'Extra', icone: '✨', tipo: 'receita', grupo: 'renda' },
  { id: 'mercado', nome: 'Mercado', icone: '🛒', tipo: 'despesa', grupo: 'essencial' },
  { id: 'moradia', nome: 'Moradia', icone: '🏠', tipo: 'despesa', grupo: 'essencial' },
  { id: 'transporte', nome: 'Transporte', icone: '🚌', tipo: 'despesa', grupo: 'essencial' },
  { id: 'saude', nome: 'Saúde', icone: '💊', tipo: 'despesa', grupo: 'essencial' },
  { id: 'educacao', nome: 'Educação', icone: '📚', tipo: 'despesa', grupo: 'essencial' },
  { id: 'lazer', nome: 'Lazer', icone: '🎉', tipo: 'despesa', grupo: 'desejo' },
  { id: 'assinaturas', nome: 'Assinaturas', icone: '📺', tipo: 'despesa', grupo: 'desejo' },
  { id: 'dizimo', nome: 'Dízimo e doações', icone: '🙏', tipo: 'despesa', grupo: 'objetivo' },
  { id: 'pets', nome: 'Pets', icone: '🐾', tipo: 'despesa', grupo: 'essencial' },
  { id: 'dividas', nome: 'Dívidas', icone: '💳', tipo: 'despesa', grupo: 'essencial' },
  { id: 'outros', nome: 'Outros', icone: '📦', tipo: 'despesa', grupo: 'desejo' },
];

export function categoriasIniciais(): Categoria[] {
  return CATEGORIAS_PADRAO.map((c, i) => ({ ...c, usos: 0, arquivada: false, ordem: i }));
}

/** Peso de cada categoria ao sugerir orçamentos quando ainda não há histórico. */
export const PESO_SUGERIDO: Record<string, number> = {
  moradia: 30,
  mercado: 18,
  transporte: 10,
  saude: 6,
  educacao: 6,
  dividas: 8,
  pets: 3,
  lazer: 8,
  assinaturas: 4,
  dizimo: 3,
  outros: 4,
};
