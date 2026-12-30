# PROGRESSO (atualizado em 30/12/2026, ciclo 8 — F06 resolvido de verdade)

## PRIORIDADE 1 FECHADA: F06 "Resumo do mês" em produção
Zago testou em produção às 13:08 (depois do deploy do erro-por-consulta) e
o F06 continuava — prova de que a consulta falhava de verdade, não só o
estado do app. Entrou no Chrome como Guilherme (Fase 2), e junto achamos a
causa real: **a coleção `resumos` nunca teve índice para
`orderBy(documentId(), 'desc')`** (único uso de `documentId()` no projeto,
em `repo.restricaoResumos()`). O automático de campo único cobre campos
normais, mas não `__name__` descendente nesse projeto — sempre precisa de
índice explícito, e nunca tinha sido criado (nem no arquivo, nem no
projeto real).

- Peguei a mensagem completa do Firestore (não só o código) patchando
  `console.warn` no Chrome via `javascript_tool` — sem extrair token nem
  credencial nenhuma, só lendo o que a própria instância já autenticada do
  app devolvia. Decodifiquei o link (protobuf em base64) pra confirmar
  exatamente o índice pedido antes de abrir o Console.
- Zago logou no Console do Firebase (Google, conta dele — login separado
  do PIN do app) e eu cliquei em "Criar" no índice exato.
- Confirmado em produção, com hard reload: sem aviso de F06, sem erro no
  console, "Saiu no mês" mostra R$ 116,00 vindo do resumo salvo de
  verdade (antes era o cálculo de plano B).
- `firestore.indexes.json` atualizado com esse índice (`487f5f1`).
- `scripts/verificar-indices.cjs` tinha um ponto cego exatamente nesse
  caso (ignorava `documentId()` por completo) — corrigido e testado
  (revertendo o índice localmente, confirmei que ele acusa agora).
- `lib/financas/erros.ts`: `montarLogFin` manda a mensagem completa do
  Firestore ao console só em failed-precondition (único código que nunca
  fala de dado de usuário, só da consulta) — foi assim que consegui o
  link pra decodificar (`9db5508`).

**Efeito colateral descoberto durante o deploy**: adicionar `@playwright/
test` como devDependency fez o build da Vercel instalar os navegadores
dele durante `npm install` (desnecessário em produção). Corrigido com
`PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` no `vercel.json` (`8ebfaca`) — os
dois deploys (com e sem o fix) terminaram com sucesso, mas o fix evita
builds mais lentos daqui pra frente.


Missão em andamento: deixar tudo testado e corrigido, com ciclos de
achar/corrigir/validar/publicar/retestar. Sem pedir aprovação, exceto a
entrada do PIN no Chrome (Fase 2) quando chegar a hora.

## Ambiente
- Java não estava instalado (Homebrew não compila JDK neste Mac Intel e o
  cask pede sudo interativo). Resolvido: extraí o Temurin 21 já baixado no
  cache do Homebrew sem sudo, em `~/.local/jdk/root/.../Contents/Home`. Para
  rodar `npm run test:regras`, exportar `JAVA_HOME`/`PATH` antes:
  `export JAVA_HOME="$HOME/.local/jdk/root/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home"`
  `export PATH="$JAVA_HOME/bin:$PATH"`
- `gh api repos/zagojav/ZagoApp_/commits/<sha>/status` confirma o deploy da
  Vercel por commit (usei isso em vez do CLI da Vercel, que pede login).

## Feito neste ciclo (commitado e no ar)
1. **Problema 1 (Resumo zerado / failed-precondition) já tinha sido corrigido
   antes deste ciclo** (commits a01803d/d147793, na sessão passada): erro por
   consulta, Resumo calcula dos lançamentos quando o resumo salvo falha, tela
   Diagnóstico. Conferi: índices batem exatamente com as 5 consultas
   compostas do código (script novo abaixo).
2. **Problema 2 (texto "salvar" em erro de leitura) corrigido**
   (`f7ad5da`): `traduzirErro()` agora recebe a operação (leitura/escrita) e
   escolhe "carregar" ou "salvar". Pontos de leitura (listener, extrato,
   timeout geral, Diagnóstico > Leituras) passam `'leitura'` explicitamente.
   Teste novo em `lib/financas/erros.test.ts`.
3. **Verificador de índices** (`f7ad5da`): `npm run check:indices`
   (`scripts/verificar-indices.cjs`) lê o AST do TypeScript, junta
   where()/orderBy() da mesma função e falha se faltar índice composto em
   `firestore.indexes.json`. Hoje: 0 erros, 1 aviso (campo dinâmico do
   filtro do extrato, conferido manualmente — está coberto).
4. **"Contas a vencer" ligado no painel Hoje** (`aaae6d8`): o componente já
   existia pronto, só faltava buscar o dado. `hooks/useContasAVencer.ts` +
   `lib/financas/contasAVencer.ts` (função pura testada).

Gates depois de cada commit: tsc 0, lint 0, unit (303/303 agora), ui
(14/14), regras no emulador (55/55), check:indices ok. Deploy confirmado via
GitHub (`state: success`) nos dois commits.

## Feito no ciclo 2
5. **Aporte de meta vira lançamento** (`780e936`): com conta escolhida, cria
   a despesa (já paga) junto, no mesmo lote da meta; removendo o aporte,
   desfaz o lançamento também. Aportes antigos (sem conta) continuam como
   antes. Testes novos em `lib/financas/lancamento.test.ts` e
   `testes/regras/repositorio.test.ts` (3 casos: com conta, remoção, sem
   conta). unit 306/306, regras 58/58.
6. **CSV com preço entra no histórico de preços** (`c723b97`): item
   importado com preço E rede grava também em `price_history` (mesmo lote),
   no formato que `menorPrecoPorRede` já lê. Sem rede ou sem preço, não
   entra. Desfazer a importação apaga os preços também.
   `testes/regras/compras-importacao.test.ts` novo (4 casos). regras 62/62.

## Feito nos ciclos 3-5
7. **Cloudinary `f_auto,q_auto`** (`0d45b5d`, checklist #2): as 3 telas que
   mostram foto de perfil (avatar, menu lateral, preview do upload) agora
   pedem a imagem com `f_auto,q_auto` (formato/qualidade automáticos). Só
   muda como a foto já salva é pedida de volta — não mexe no preset de
   upload (continua pendente a configuração do preset Unsigned, seção
   "Esperando o Zago"). `lib/fotoUrl.ts` puro e testado.
8. **Notificação local no Android por data** (`350dba5`): lembrete com data
   entendível agenda um aviso às 9h de Brasília daquele dia, que dispara
   mesmo com o app fechado (Android só — iOS continua com aviso dentro do
   app, decisão já tomada antes). `lib/lembretes/notificacao.ts` puro e
   testado; `hooks/useReminders.ts` reconcilia o agendado a cada mudança
   (cancela o que foi concluído/apagado/mudou, agenda o que falta).
   **Não dá pra testar notificação local num emulador/CI** — só num
   Android real, depois do próximo APK (ver seção "Esperando o Zago").

Deploys confirmados por commit (`gh api repos/zagojav/ZagoApp_/commits/
<sha>/status`): `780e936`, `c723b97`, `0d45b5d` success. `350dba5` ainda
não conferido na próxima retomada.

## Investigado e NÃO feito (precisa do Zago)
- **Documento solto em `users`** (`X58qZSefVq3YjHgzTlWi`, só campo "_"):
  não dá pra ler/apagar daqui — exige credencial de admin do Firebase
  (login do `firebase-tools` ou chave de serviço), que não existe neste
  ambiente, e `.env` está bloqueado por hook de segurança (correto, não
  tentei contornar). É coisa de 10 segundos no Firebase Console
  (Firestore Database > `users` > abrir o documento > excluir). Vai pro
  RELATORIO_QA.md como item só do Zago.

## Feito nos ciclos 6-7
9. **Checklist #15 e #22** (`92f4d0f`): `asyncRoutes.web: true` no plugin do
   expo-router — bundle geral caiu de 3,9 MB pra 989 KB; Finanças (com
   react-native-svg) ganhou pedaço próprio de 280 KB, cada rota só baixa o
   que usa. Validado: export web ok, servido local e aberto no Chrome
   (/financas, /listas), console limpo, redireciona certo.
10. **Checklist #30, Speed Insights** (`17d38ea`): dependência nova
    `@vercel/speed-insights` (2.1.1, grátis) — só entra no bundle web
    (import dinâmico atrás de `Platform.OS==='web'`). Validado local: pede
    o script certo (`/_vercel/speed-insights/script.js`, 404 fora da
    Vercel é esperado), sem quebrar nada.

Todos os itens do checklist dos 31 pontos que dependiam só de código estão
fechados agora (2, 15, 22, 30). Restam só os que exigem o Zago (13 não se
aplica, 29 não se aplica).

## Próximo (ordem planejada, ainda não feito)
- Editar/excluir só com internet: não entra como fix rápido. Precisa de
  outbox/fila offline pra não arriscar a atomicidade do lote
  lançamento+resumo+conta. Vai ficar registrado como pendente de
  arquitetura, não "não fiz por esquecimento".
- Fase 1 (Playwright E2E completo, 6 perfis, Chromium+WebKit, claro/escuro):
  ainda não comecei — é o item de maior esforço restante. Projeto não tem
  Playwright instalado ainda (seria dependência nova, vou avisar antes de
  instalar).
- Fase 2 (produção via Claude in Chrome): preciso pedir ao Zago, uma única
  vez, pra entrar no perfil Guilherme digitando o PIN. Ainda não pedi.

## Esperando o Zago (herdado do RELATORIO_NOITE, não mudou)
- Testar login no iPhone/computador, variáveis do Cloudinary na Vercel,
  passo 5 (APK novo) e depois 6 e 7 da migração de segurança.

Relatório completo da sessão anterior: RELATORIO_NOITE.md. O relatório desta
missão vai em RELATORIO_QA.md quando o ciclo fechar uma rodada completa.
