# PROGRESSO (atualizado em 30/12/2026, ciclo 9 — ALERTA: dado real sumiu)

## PARADO: transações de dezembro do Guilherme sumiram em produção
Depois de confirmar o F06 corrigido (Resumo mostrando R$ 116,00 de verdade),
seguindo pra expansão dos testes, `usuarios/guilherme/financas/dados/transacoes`
está **vazia** (zero documentos) e `resumos/2026-12` está **zerado**
(`entrou: 0`, `saiu: 0`, todas as categorias em 0), com `atualizadoEm` bem
recente (dentro da janela desta sessão de teste).

- Não achei nenhum commit meu que mexa em `transacoes` ou no cálculo do
  resumo nesse meio tempo (só `0fbce39`/`7efd769`, regra de `markets` e
  `priceItems` — nada de Finanças).
- Não cheguei a testar editar/excluir/"apagar tudo" ainda (estava na lista
  de pendente, não feito).
- Não dá pra ver corpo de requisição no canal Listen do Firestore (gRPC-web
  binário) pra confirmar qual escrita exata zerou isso — não existe log de
  auditoria no plano Spark.
- Resumo recém-reescrito batendo com zero transações sugere que ou (a) uma
  exclusão real aconteceu (minha ou sua) e o resumo só recalculou certo pro
  novo estado vazio, ou (b) o R$ 116 que vimos era de um lançamento de teste
  que foi desfeito/apagado depois.

**Resolvido com o Zago**: não foi perda de dado real. O R$116 de mercado era
um lançamento de teste dele mesmo, que ele já tinha apagado e recriado antes
dessa sessão — não achei a causa exata da escrita que zerou o resumo (sem
log de auditoria no Spark pra confirmar), mas o próprio Zago confirmou que
é esperado.

**Regra daqui pra frente em produção** (perfil real do Guilherme):
- só criar/editar/apagar lançamentos marcados "TESTE QA", só os que eu
  mesmo criei nesta sessão;
- nunca "apagar tudo" nem exclusão em massa no perfil real;
- no fim do ciclo, limpar só o que tem a marca "TESTE QA";
- editar/excluir/"apagar tudo" como fluxo testado de verdade (incluindo
  casos de erro) só no emulador (Fase 1), nunca em produção.

Seguindo com a expansão dos testes agora.

## Finanças testado de ponta a ponta em produção (ciclo 9)
Tudo com lançamentos "TESTE QA", limpos ao final (menos conta/categoria de
teste, que o app só arquiva/esconde, não apaga — ver pendências):

- **Lançar**: despesa, receita, transferência. Parcelar (3x, centavo
  sobrando na última parcela, correto). Repetir todo mês (cria a regra em
  Repetições, testado excluir). Editar parcela (só esta/esta e próximas/
  todas) e excluir (mesmas 3 opções) — tudo certo.
- **Extrato**: busca por texto, filtros (tipo/situação/categoria/conta),
  Planilha, Resumo (gráfico 6 meses, Entrou/Saiu/A pagar).
- **Planejar**: os 4 métodos (50/30/20, envelopes, pague-se primeiro, base
  zero) calculam certo em cima da renda real (R$ 1.900). Simulador de
  dívidas (bola de neve/avalanche) com 2 dívidas de teste: ordena certo
  (menor valor = maior juros aqui, então bateu igual nos dois métodos).
- **Metas**: criar, aportar com conta (vira lançamento de verdade, "Guardado
  para X"), remover aporte (desfaz o lançamento e o valor guardado junto),
  excluir meta.
- **Contas a pagar**: criar com data futura, "Marcar como pago", editar,
  excluir.
- **Contas e cartões**: criar conta nova, transferência real entre 2 contas
  (saldo migra certo nas duas), excluir a transferência reverte as duas.
  Só existe "Arquivar conta", não "Excluir conta" — por design (guarda
  histórico).
- **Categorias**: criar; só existe "Esconder", não excluir — mesmo design.
- **Diagnóstico**: rodei, 100% OK (todas as leituras e gravações de teste).
- **Meus dados**: baixar CSV e baixar JSON funcionam. NÃO toquei em
  "Apagar tudo" (regra da missão).

**Achado cosmético**: toast de exportar CSV diz "1 lançamentos exportados"
(deveria ser singular). Baixa prioridade, registrar no RELATORIO_QA.md.

**Achado de UX, não é bug de dado**: depois de operações feitas a partir da
aba Metas (aportar/remover aporte), a aba Lançamentos às vezes não atualiza
em tempo real sem um reload da página — o dado no Firestore está sempre
certo (confirmado toda vez com reload), só o listener local não propaga.
Vale investigar depois, não é urgente.

**Limpeza concluída**: como o app não tem exclusão de conta/categoria na UI
(só arquivar/esconder), apaguei os 3 documentos de teste direto no Firebase
Console (conta "TESTE QA conta", categoria "TESTE QA categoria" e o mercado
"TESTE QA mercado" de Listas) depois de conferir cada um pelo conteúdo
antes de excluir. Confirmado só os documentos de teste, nada real tocado.

Também testei Listas (Farmácia: criar/excluir item; Mercado: criar/usar
"mercado atual" nos Preços — confirma que o bug de loading infinito de
`markets`/`priceItems` corrigido neste ciclo funciona de ponta a ponta em
produção, sem erro no console).

## Afazeres: achado e corrigido (ciclo 9)
Criar tarefa com frequência "Uma vez" sem preencher Data sempre falhava com
alerta "Data inválida" — mas o campo "Data" não tinha "*" (só "Título *"
tinha), então parecia opcional e não era. Reproduzido em produção. Causa:
`components/telas/afazeres.tsx` linha 164 exige data pra frequência `once`,
mas o rótulo (linha 414) não indicava isso. Corrigido: label agora é
"Data *" quando a frequência é "Uma vez" (`8d819a5`). unit 317/317, sem
mudar a regra de negócio (data continua obrigatória pra "Uma vez", só o
rótulo agora avisa antes de tentar salvar). Deploy em andamento.

## Outras telas conferidas sem erro (ciclo 9)
- Listas > Farmácia: criar/excluir item, sem erro no console.
- Listas > Mercado > Preços: modal "Qual mercado você está agora?" abre
  normal (confirma o fix de `markets`/`priceItems` funcionando em
  produção, sem loading infinito).
- Pets: carrega os 5 pets da família sem erro (não mexi, dado real).
- Configurações > Trocar PIN: tela abre certo; não digitei o PIN real do
  Zago (não é dado de teste, é segurança da conta dele).

Deploy confirmado (`8d819a5`, status success) e retestado em produção:
"Data *" aparece certo, modal fechado sem criar nada (limpo).

Sair/Trocar perfil não testados nesta sessão (exigiriam novo PIN seu, e
combinamos pedir isso só uma vez). RELATORIO_QA.md escrito na raiz do
projeto com tudo testado, bugs achados/corrigidos e pendências.

## Ciclo 10: textos no singular corrigidos + Slow 4G medido
- Achei mais 3 lugares com o mesmo bug do "1 lançamentos exportados"
  (contagem sempre no plural): "X somados"/"X ignorados" na importação de
  CSV de Compras, e o rótulo de acessibilidade (leitor de tela) dos totais
  em Lançamentos. Corrigidos (`2fe2729`), unit 317/317, deploy confirmado
  e retestado em produção (criei 1 lançamento de teste, exportei, apareceu
  "1 lançamento exportado", apaguei o teste depois).
- Medi Home e Finanças sob Slow 4G (RTT 150ms, 1,6 Mbps) com Playwright
  (Chromium à parte, sem usar sua sessão): Home ~4,9s, Finanças ~4,7s,
  ambas passam de 3s. O gargalo são 3 arquivos JS compartilhados por todo
  o app (~770 KB: `__common`, `entry`, `_layout`), não o código de cada
  tela — `inicio.js` e `financas.js` sozinhos carregam rápido (<2s).
  Detalhes e tabela completa no RELATORIO_QA.md seção 5. Não mexi no
  bundle ainda (é item de performance pra decidir, não bug).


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
- Testar login no iPhone/computador, passo 5 (APK novo) e depois 6 e 7 da
  migração de segurança.

## Ciclo 12: novo APK Android pra Lucas, Emanuella e Renata (31/12/2026)
Passo 5 da migração de segurança.

1. **Variáveis no ambiente `production` do expo.dev**: estava **vazio**, nada
   configurado (`eas env:list production` não achou nenhuma). Adicionei as
   10 que o app usa fora da web (`eas env:set production`, visibilidade
   `plaintext` por serem públicas por design, mesmo valor do `.env.local`):
   as 7 do Firebase, `EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME=abak8cy0`,
   `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET=zagoapp_fotos` e
   `EXPO_PUBLIC_API_BASE_URL=https://zago-app.vercel.app` (essa já tinha
   fallback no código, mas deixei explícita). `EXPO_PUBLIC_RECAPTCHA_SITE_
   KEY` e `EXPO_PUBLIC_USE_FIREBASE_EMULATOR` não entram: são só do build
   web/emulador, não existem no Android.
2. **Login por token confirmado**: `utils/pin.ts` usa `/api/entrar` +
   `signInWithCustomToken` (Fase 0 da migração, já feita antes). Sem
   `signInAnonymously` em nenhum lugar do código. `services/api.ts` usa
   `EXPO_PUBLIC_API_BASE_URL` com fallback pra `https://zago-app.vercel.app`
   (produção) quando a variável não existe — confirmei que ela também
   ficou certa no ambiente `production` do EAS (item 1).
3. **versionCode**: gerenciado remoto pelo EAS (`appVersionSource: remote`
   no `eas.json`), incrementa sozinho a cada build (`autoIncrement: true`).
   Não precisei editar nada à mão; foi de 2 → 5 ao longo do ciclo (ver
   achado abaixo, 2 builds extras por causa do ajuste de perfil).
4. **Achado: perfil `production` nunca tinha sido usado pra build Android**
   (todo build anterior foi pelo `preview`). Primeiro build com `production`
   saiu `.aab` (App Bundle), que não dá pra instalar fora da Play Store —
   não serve pro que foi pedido. Corrigi o `eas.json`
   (`android.buildType: apk`), mas isso mudou a resolução do ambiente de
   variáveis pra "preview" (vazio) por causa do `distribution: internal`
   novo — build cancelado a tempo, antes de sair sem Firebase/Cloudinary.
   Corrigido com `environment: production` explícito no perfil. Confirmado
   com `eas config` antes de rodar de novo.
   **Atenção pro dia de submeter na Play Store (passo 6/7, ainda não
   feito)**: o perfil `production` agora gera APK (`distribution: internal`),
   não AAB — rever esse `eas.json` nessa hora, porque a Play Store pede
   AAB pra apps novos.
5. **Build final**: `eas-cli build -p android --profile production`,
   logado como `zago.dev` (sem precisar pedir login), versionCode 5,
   keystore remoto de sempre (`nDwqII3vdy`). APK:
   https://expo.dev/artifacts/eas/f0HOQrryY-MSQ6qWw8g195WM-0aZLiDbV9TZDjaLNRw.apk
   — ainda não testei instalar/abrir (isso é com o Zago, nos aparelhos
   reais). Passos 6 e 7 continuam não feitos, por pedido.

## Ciclo 11: Cloudinary configurado e testado em produção (31/12/2026)
Variáveis já estavam certas na Vercel (Production). Disparei redeploy
(commit vazio `e2e836d`), testei upload de foto de perfil em produção
(POST ao Cloudinary 200, foto nova carregou certo) e restaurei a foto
original do Zago pelo próprio fluxo do app. Detalhes e um achado de cache
do CDN logo após o deploy em RELATORIO_QA.md seção 9. Checklist #2 do
Cloudinary fechado.

Relatório completo da sessão anterior: RELATORIO_NOITE.md. O relatório desta
missão vai em RELATORIO_QA.md quando o ciclo fechar uma rodada completa.
