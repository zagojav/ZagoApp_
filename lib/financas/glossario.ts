// Explicações curtas (2 linhas) dos termos técnicos. Sem jargão no texto da tela;
// quando o termo é inevitável, o "?" ao lado explica.

export type TermoId =
  | 'fatura'
  | 'fechamento'
  | 'vencimento'
  | 'bola-de-neve'
  | 'avalanche'
  | 'pode-gastar'
  | 'base-zero'
  | 'envelopes'
  | '50-30-20'
  | 'pague-se-primeiro'
  | 'reserva'
  | 'orcamento'
  | 'recorrencia'
  | 'juros'
  | 'saldo-do-dia'
  | 'a-pagar'
  | 'parcelar'
  | 'transferencia';

export const GLOSSARIO: Record<TermoId, { titulo: string; texto: string }> = {
  fatura: {
    titulo: 'Fatura',
    texto: 'É a conta do cartão: tudo que você comprou num período, para pagar de uma vez no vencimento.',
  },
  fechamento: {
    titulo: 'Dia de fechamento',
    texto: 'Dia em que a fatura "fecha". Compra feita depois desse dia só entra na fatura do mês seguinte.',
  },
  vencimento: {
    titulo: 'Dia de vencimento',
    texto: 'Último dia para pagar a fatura sem multa. Costuma ser alguns dias depois do fechamento.',
  },
  'bola-de-neve': {
    titulo: 'Bola de neve',
    texto: 'Você quita primeiro a dívida de MENOR valor. As vitórias rápidas dão ânimo e liberam dinheiro para a próxima.',
  },
  avalanche: {
    titulo: 'Avalanche',
    texto: 'Você quita primeiro a dívida com os MAIORES juros. É a que costuma sair mais barata no total.',
  },
  'pode-gastar': {
    titulo: 'Pode gastar por dia',
    texto: 'É o que sobrou, já tirando as contas que ainda vão sair, dividido pelos dias que faltam no mês (contando hoje).',
  },
  'base-zero': {
    titulo: 'Base zero',
    texto: 'Cada real da sua renda ganha um destino antes do mês começar. No fim, entrada menos planejado dá zero.',
  },
  envelopes: {
    titulo: 'Envelopes',
    texto: 'Você separa um limite para cada categoria, como envelopes de dinheiro. Acabou o envelope, acabou o gasto ali.',
  },
  '50-30-20': {
    titulo: 'Regra 50/30/20',
    texto: '50% da renda para o essencial, 30% para o que você quer e 20% para guardar ou quitar dívidas.',
  },
  'pague-se-primeiro': {
    titulo: 'Pague-se primeiro',
    texto: 'Assim que o dinheiro entra, você separa uma parte para guardar. Só depois distribui o resto dos gastos.',
  },
  reserva: {
    titulo: 'Reserva de emergência',
    texto: 'Dinheiro guardado para imprevistos. A meta usual é de 3 a 6 meses dos seus gastos fixos.',
  },
  orcamento: {
    titulo: 'Orçamento',
    texto: 'Um limite de quanto gastar numa categoria no mês. O app avisa quando chega perto de 80% e quando estoura.',
  },
  recorrencia: {
    titulo: 'Repetir todo mês',
    texto: 'Para contas fixas (aluguel, internet, salário). O app cria o lançamento sozinho todo mês.',
  },
  juros: {
    titulo: 'Juros ao mês',
    texto: 'Quanto a dívida cresce por mês se você não pagar. 5% ao mês faz R$ 100 virarem R$ 105 no mês seguinte.',
  },
  'saldo-do-dia': {
    titulo: 'Saldo do dia',
    texto: 'O que entrou menos o que saiu naquele dia. Transferências entre contas não contam.',
  },
  'a-pagar': {
    titulo: 'Contas a pagar',
    texto: 'Gastos que já têm data para vencer mas ainda não foram pagos. Marque como pago para entrar no "Saiu".',
  },
  parcelar: {
    titulo: 'Parcelar',
    texto: 'O valor total é dividido em parcelas mensais. Se não der exato, a última parcela leva os centavos que sobram.',
  },
  transferencia: {
    titulo: 'Transferência',
    texto: 'Dinheiro que muda de uma conta para outra. Não é gasto nem ganho, por isso não entra no resumo do mês.',
  },
};
