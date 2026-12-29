/**
 * "O que há de novo". Cada versão aparece uma vez por perfil: ao publicar
 * novidades, troque VERSAO_NOVIDADES e a lista abaixo.
 */
export const VERSAO_NOVIDADES = '2026.12.29';

export interface Novidade {
  titulo: string;
  texto: string;
}

export const NOVIDADES: Novidade[] = [
  {
    titulo: 'Login seguro por perfil',
    texto: 'Cada pessoa entra com o próprio PIN, e o PIN agora é conferido no servidor. Você pode trocar o seu em Configurações.',
  },
  {
    titulo: 'Compras com CSV e preço por rede',
    texto: 'Importe uma lista de um arquivo CSV e compare o preço do mesmo produto entre as redes de mercado.',
  },
  {
    titulo: 'Finanças',
    texto: 'Um lugar para acompanhar as contas da casa. Chega junto com esta atualização, em linhas gerais.',
  },
  {
    titulo: 'Ajuda e Painel de hoje',
    texto: 'Veja o que é de hoje logo na Página Inicial, procure qualquer coisa com a lupa e tire dúvidas na Central de Ajuda.',
  },
];
