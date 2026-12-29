/**
 * Conteúdo da Central de Ajuda, em linguagem simples. Para mudar um texto ou
 * acrescentar um assunto, é só editar este arquivo: a tela lê a lista inteira.
 */
import type { TopicoAjuda } from '@/lib/orientacao/orientacao';

export const TOPICOS_AJUDA: TopicoAjuda[] = [
  {
    id: 'entrar-pin',
    titulo: 'Entrar e usar o PIN',
    resumo: 'O PIN é a sua senha de 4 números. Só você deve saber o seu.',
    passos: [
      'Na primeira tela, toque no seu nome ou na sua foto.',
      'Digite os 4 números do seu PIN no teclado da tela.',
      'Se errar, o app avisa. Depois de algumas tentativas erradas ele espera um pouco antes de deixar tentar de novo.',
      'Esqueceu o PIN? Peça ao Zago para criar um novo para você.',
    ],
    sinonimos: ['senha', 'login', 'acessar', 'esqueci'],
  },
  {
    id: 'trocar-perfil',
    titulo: 'Trocar de perfil',
    resumo: 'Para outra pessoa usar o mesmo aparelho.',
    passos: [
      'Abra o menu (botão com três risquinhos, no canto de cima).',
      'Toque em Sair, lá embaixo.',
      'Escolha o outro perfil e digite o PIN dele.',
    ],
    sinonimos: ['sair', 'outra pessoa', 'logout'],
  },
  {
    id: 'foto',
    titulo: 'Colocar a sua foto',
    resumo: 'A foto aparece no menu e na bolinha do alto da Página Inicial.',
    passos: [
      'Na Página Inicial, toque na bolinha da foto, ao lado do menu.',
      'Escolha a foto no aparelho.',
      'Confirme. A foto muda para todos da família.',
    ],
    sinonimos: ['avatar', 'imagem', 'perfil'],
  },
  {
    id: 'listas-compras',
    titulo: 'Listas e Compras',
    resumo: 'A lista do Mercado fica igual para todos, ao vivo.',
    passos: [
      'Abra o menu, toque em Listas e depois em Mercado.',
      'Use o botão de adicionar (+), escreva o produto e a quantidade.',
      'Para marcar o que já foi para o carrinho, ligue o modo "Estou no Mercado" (veja o próximo assunto).',
      'Para apagar um item, use a lixeira. O app pergunta antes de apagar.',
    ],
    sinonimos: ['mercado', 'supermercado', 'comprar', 'carrinho', 'favoritos', 'whatsapp'],
  },
  {
    id: 'estou-no-mercado',
    titulo: 'Modo "Estou no Mercado"',
    resumo: 'Liga a marcação dos itens enquanto você anda pelo mercado.',
    passos: [
      'Dentro do Mercado, toque no botão "Estou no Mercado". Ele fica marcado com um check.',
      'Toque em cada item quando colocar no carrinho. Todos da família veem na hora.',
      'A barra mostra quantos itens já foram coletados.',
      'Ao sair do mercado, toque no botão de novo para desligar o modo.',
    ],
    sinonimos: ['carrinho', 'coletado', 'modo mercado', 'preco'],
  },
  {
    id: 'importar-csv',
    titulo: 'Importar uma lista por CSV',
    resumo: 'CSV é um arquivo de planilha simples. Serve para colocar vários itens de uma vez.',
    passos: [
      'No Mercado, toque em Importar CSV.',
      'Escolha o arquivo no aparelho, ou cole o texto do CSV.',
      'A única coluna obrigatória é Item. As outras (Quantidade, Unidade, Categoria, Preço, Rede e Observação) são opcionais.',
      'Cabem até 500 itens e 1 MB. Se mudar de ideia, toque em Desfazer importação logo depois.',
    ],
    sinonimos: ['planilha', 'excel', 'arquivo', 'importacao', 'exportar'],
  },
  {
    id: 'pets',
    titulo: 'Pets',
    resumo: 'Anotações de cuidados de cada bichinho: vacina, remédio, banho.',
    passos: [
      'Abra o menu e toque em Pets.',
      'Cada pet tem o seu bloco, com as anotações dele.',
      'Toque em adicionar, escreva o assunto e a data (por exemplo 15/01).',
      'Anotações com a data de hoje aparecem no painel Hoje da Página Inicial.',
    ],
    sinonimos: ['cachorro', 'gato', 'vacina', 'veterinario', 'racao'],
  },
  {
    id: 'afazeres',
    titulo: 'Afazeres da casa',
    resumo: 'Tarefas da família, com responsável e repetição.',
    passos: [
      'Abra o menu e toque em Afazeres.',
      'Toque em adicionar. Escreva o que precisa ser feito e escolha quem faz.',
      'Escolha a frequência: uma vez, todo dia ou em dias da semana.',
      'Quem for o responsável marca como feito na própria Página Inicial.',
    ],
    sinonimos: ['tarefas da casa', 'frequencia', 'responsavel', 'rotina'],
  },
  {
    id: 'lembretes',
    titulo: 'Lembretes',
    resumo: 'Recados só seus, com data. São particulares do seu perfil.',
    passos: [
      'Na Página Inicial, vá até a seção de lembretes e toque no +.',
      'Escreva o assunto e a data, no formato dia/mês (por exemplo 07/09).',
      'No dia, o lembrete aparece no painel Hoje. Se passar da data, ele aparece como atrasado.',
      'Toque no check para concluir. Dá para reabrir depois.',
    ],
    sinonimos: ['aviso', 'recado', 'data', 'atrasado'],
  },
  {
    id: 'minhas-tarefas',
    titulo: 'Minhas tarefas',
    resumo: 'Sua lista pessoal de coisas a fazer.',
    passos: [
      'Na Página Inicial, na seção Minhas tarefas, toque no +.',
      'Escreva a tarefa e salve.',
      'Toque na tarefa para marcar como feita. A barra de progresso mostra como está o seu dia.',
    ],
    sinonimos: ['to do', 'afazer pessoal', 'lista pessoal'],
  },
  {
    id: 'calendario',
    titulo: 'Calendário',
    resumo: 'Seus compromissos em um calendário só seu.',
    passos: [
      'Na Página Inicial, toque em Meu calendário.',
      'Toque num dia para ver ou criar um compromisso.',
      'Preencha o título e salve.',
    ],
    sinonimos: ['agenda', 'compromisso', 'evento'],
  },
  {
    id: 'configuracoes',
    titulo: 'Configurações e trocar o PIN',
    resumo: 'Aqui você muda o seu PIN quando quiser.',
    passos: [
      'Abra o menu e toque em Configurações.',
      'Digite o PIN atual.',
      'Digite o PIN novo e depois digite de novo para confirmar.',
      'Pronto. Na próxima vez, entre com o PIN novo.',
    ],
    sinonimos: ['senha', 'mudar pin', 'alterar pin'],
  },
  {
    id: 'financas',
    titulo: 'Finanças, em linhas gerais',
    resumo: 'Um lugar para acompanhar as contas e os gastos da casa.',
    passos: [
      'Abra o menu e toque em Finanças.',
      'Registre o que entrou e o que saiu, com valor e data.',
      'Contas que vencem hoje aparecem no painel Hoje da Página Inicial.',
    ],
    sinonimos: ['dinheiro', 'conta', 'gasto', 'despesa', 'boleto'],
  },
  {
    id: 'busca',
    titulo: 'Procurar qualquer coisa',
    resumo: 'A lupa acha afazeres, compras, pets, lembretes e tarefas.',
    passos: [
      'No celular, toque na lupa no alto da Página Inicial.',
      'No computador, aperte Ctrl e K ao mesmo tempo.',
      'Digite parte do nome. Não precisa de acento nem de maiúscula.',
      'Toque no resultado para ir até a tela certa.',
    ],
    sinonimos: ['pesquisar', 'procurar', 'achar', 'lupa'],
  },
];

/** Explicações curtas (2 linhas) dos termos que aparecem nas telas. */
export const TERMOS: Record<string, string> = {
  pin: 'É a sua senha de 4 números. Só você deve saber o seu. Dá para trocar em Configurações.',
  csv: 'É um arquivo de planilha simples. Serve para colocar vários itens na lista de uma vez, de um jeito só.',
  frequencia: 'Diz quando o afazer se repete: só uma vez, todo dia, ou em dias escolhidos da semana.',
  gtin: 'É o número do código de barras do produto. Ajuda o app a reconhecer o mesmo item em mercados diferentes.',
  rede: 'É a marca do mercado (por exemplo uma rede de supermercados). O app guarda o preço de cada rede para comparar.',
};
