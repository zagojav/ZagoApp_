/** Dicas do tour guiado de cada seção (2 a 3 por seção). */
import type { SecaoTour } from '@/lib/orientacao/orientacao';

export interface PassoTour {
  titulo: string;
  texto: string;
}

export const TOURS: Record<SecaoTour, { nome: string; passos: PassoTour[] }> = {
  home: {
    nome: 'Página Inicial',
    passos: [
      { titulo: 'O painel Hoje', texto: 'No alto você vê o que é de hoje: afazeres, lembretes, compras e cuidados dos pets. Toque numa linha para ir até a tela.' },
      { titulo: 'Procurar', texto: 'A lupa no alto acha qualquer coisa. No computador, aperte Ctrl e K.' },
      { titulo: 'Precisa de ajuda?', texto: 'No menu tem a Central de Ajuda, com o passo a passo de cada tela.' },
    ],
  },
  listas: {
    nome: 'Listas',
    passos: [
      { titulo: 'Mercado e Farmácia', texto: 'Toque numa lista para abrir. Todos da casa veem as mudanças na hora.' },
      { titulo: 'Estou no mercado', texto: 'Dentro do Mercado, ligue este botão para marcar os itens conforme coloca no carrinho.' },
    ],
  },
  pets: {
    nome: 'Pets',
    passos: [
      { titulo: 'Um bloco por pet', texto: 'Cada pet tem as suas anotações. Toque para adicionar ou editar.' },
      { titulo: 'Anotações com data', texto: 'Escreva a data no formato dia/mês (15/01). No dia, a anotação aparece no painel Hoje.' },
    ],
  },
  afazeres: {
    nome: 'Afazeres',
    passos: [
      { titulo: 'Tarefas da casa', texto: 'Crie um afazer, escolha quem faz e quando se repete.' },
      { titulo: 'Marcar como feito', texto: 'Quem é o responsável marca como feito. Os atrasados avisam quem criou.' },
    ],
  },
  configuracoes: {
    nome: 'Configurações',
    passos: [
      { titulo: 'Trocar o PIN', texto: 'Digite o PIN atual, depois o novo duas vezes. Só você deve saber o seu.' },
    ],
  },
};
