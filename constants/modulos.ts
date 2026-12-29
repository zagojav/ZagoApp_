/**
 * Quais módulos opcionais existem nesta versão do app.
 *
 * O painel "Hoje", a busca e o "Começar aqui" têm um espaço para Finanças,
 * mas o módulo `lib/financas` chega por outra branch. Enquanto ele não existir
 * a flag fica `false` e nada de Finanças aparece (nenhum dado inventado).
 *
 * Ao juntar a branch de Finanças: troque para `true` e ligue a lista de
 * contas em `components/hoje/BlocoHoje.tsx` (propriedade `contas`) e os
 * lançamentos em `components/busca/BuscaGlobal.tsx`.
 */
export const FINANCAS_DISPONIVEL = false;
