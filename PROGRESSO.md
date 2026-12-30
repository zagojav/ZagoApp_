# PROGRESSO (atualizado em 30/12/2026, ciclo 1 da missão "ZagoApp 100%")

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

## Próximo (ordem planejada, ainda não feito)
- Aporte de meta virar lançamento em Finanças.
- CSV importado com preço (Compras) entrar no histórico de preços.
- Notificação local no Android por data (lembretes).
- Cloudinary: `f_auto,q_auto` nas imagens de exibição (checklist #2) — só
  parâmetro de URL na entrega, não mexe no preset de upload.
- Documento solto em `users` (`X58qZSefVq3YjHgzTlWi`, só campo "_"):
  investigar com Admin SDK antes de decidir apagar.
- Checklist #15 (lazy loading na web) e #22 (lib de gráfico só em Finanças).
- Checklist #30 (Vercel Speed Insights) — único item que precisa de uma
  dependência nova (`@vercel/speed-insights`, grátis); vou avisar antes.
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
