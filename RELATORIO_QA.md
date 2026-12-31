# Relatório de QA em produção (30/12/2026)

Resumo em uma frase: o F06 (Resumo do mês com erro) foi resolvido de
verdade, achei e corrigi mais 3 bugs reais testando tudo em produção como
o Guilherme, e o resto das telas passou sem erro. Tudo no ar em
https://zago-app.vercel.app.

---

## 1. A prioridade 1: F06 "Resumo do mês" — resolvido

Você pediu prova real, não só raciocínio em cima do código. Entrei no
Chrome como Guilherme (você digitou o PIN uma vez) e achei a causa de
verdade:

- **Causa real**: a coleção `resumos` nunca teve índice para
  `orderBy(documentId(), 'desc')` — único uso de `documentId()` no
  projeto. O Firestore indexa campo único sozinho, mas não `__name__`
  descendente; sempre precisou de índice explícito, que nunca existiu
  (nem no arquivo `firestore.indexes.json`, nem no projeto real).
- Peguei a mensagem completa do erro do Firebase (sem extrair token ou
  credencial nenhuma) e decodifiquei o link do índice antes de abrir o
  Console.
- Você criou o índice no Firebase Console (login à parte, com a sua conta
  Google). Confirmado em produção, com hard reload: sem aviso de F06, sem
  erro no console, "Saiu no mês" mostrando R$ 116,00 vindo do resumo salvo
  de verdade (não do cálculo de plano B).
- `firestore.indexes.json` atualizado (`487f5f1`) e o verificador de
  índices (`scripts/verificar-indices.cjs`) corrigido — ele tinha um ponto
  cego exatamente nesse caso (ignorava `documentId()`).

## 2. Mistério do "Resumo zerado" — não era bug

Durante a expansão dos testes, o Resumo de dezembro do Guilherme apareceu
zerado (transações vazias). Pareceu perda de dado real e gerei alarme.
Você confirmou: era um lançamento de teste seu (o R$ 116 de mercado) que
já tinha apagado e recriado antes da sessão. Regra combinada daqui pra
frente: só eu crio/edito/apago lançamentos marcados "TESTE QA" em
produção; editar/excluir/"apagar tudo" de verdade só no emulador.

## 3. Bugs achados e corrigidos neste ciclo

| Bug | Causa | Correção |
|---|---|---|
| F06: "Resumo do mês" falhava em produção | Faltava índice `__name__` DESCENDING em `resumos` | Índice criado e publicado; `firestore.indexes.json` atualizado |
| `markets`/`priceItems` sem regra, travava "Qual mercado?" num loading infinito | Coleções novas sem bloco de regra no `firestore.rules`; hooks sem callback de erro | Regras adicionadas; `useMarkets`/`usePriceItems` ganharam estado de erro exibido na tela |
| Criar tarefa "Uma vez" sem data sempre falhava com "Data inválida" | Campo exige data pra frequência `once`, mas o rótulo não tinha "*" (só "Título *") | Label vira "Data *" quando a frequência é "Uma vez" — confirmado em produção após o deploy (`8d819a5`) |
| Textos no singular errado em contagens (4 pontos) | "1 lançamentos exportados" (Finanças > Meus dados), "X somados"/"X ignorados" sempre no plural (importar CSV de Compras), rótulo de acessibilidade "X lançamentos" sempre no plural (Lançamentos, leitor de tela) | Cada um agora checa `=== 1` e usa a forma singular. Confirmado em produção: criei 1 lançamento de teste e exportei — mostrou "1 lançamento exportado" |

## 4. O que foi testado, por módulo

### Finanças (testado de ponta a ponta em produção)
- **Lançar**: despesa, receita, transferência. Parcelar (3x, centavo
  sobrando na última parcela — certo). Repetir todo mês. Editar e excluir
  parcela com as 3 opções de escopo (só esta / esta e as próximas / todas).
- **Extrato**: busca, filtros, Planilha, Resumo (gráfico 6 meses, Entrou/
  Saiu/A pagar).
- **Planejar**: os 4 métodos (50/30/20, envelopes, pague-se primeiro, base
  zero) batem com a renda real. Simulador de dívidas (bola de neve/
  avalanche) com 2 dívidas de teste.
- **Metas**: criar, aportar com conta (vira lançamento de verdade),
  remover aporte (desfaz o lançamento junto), excluir meta.
- **Contas a pagar**: criar, marcar como pago, editar, excluir.
- **Contas e cartões**: criar conta, transferência real entre 2 contas
  (saldo migra certo), excluir reverte as duas. Só "Arquivar", não
  excluir — por design (guarda histórico).
- **Categorias**: criar; só "Esconder", mesma lógica.
- **Diagnóstico**: 100% OK (leituras e gravações de teste).
- **Meus dados**: baixar CSV e JSON funcionam. Não toquei em "Apagar
  tudo".

### Listas
- **Farmácia**: criar/excluir item, sem erro.
- **Mercado > Preços**: confirma o fix de `markets`/`priceItems` — modal
  "Qual mercado você está agora?" abre normal, sem loading infinito.

### Outras telas
- **Afazeres**: criar/cancelar tarefa; achei e corrigi o bug da Data (ver
  seção 3).
- **Pets**: carrega os 5 pets da família sem erro (não mexi, dado real).
- **Configurações > Trocar PIN**: tela abre certo; não digitei o PIN real
  do Guilherme (não é dado de teste).
- **Ajuda**: busca e artigos carregam sem erro.

### Limpeza
Todos os dados de teste criados nesta sessão ("TESTE QA ...") foram
apagados ao final — lançamentos, meta, dívidas, conta e categoria de
teste (essas duas últimas direto no Firebase Console, porque o app só
arquiva/esconde, não exclui de verdade — por design, pra manter
histórico).

## 5. Medição de carregamento sob Slow 4G

Pedido seu, feito com Playwright (Chromium à parte, sem mexer na sua
sessão) com throttling de rede real via DevTools Protocol: RTT 150 ms,
download 1,6 Mbps, upload 750 Kbps — o "Slow 4G" padrão do Lighthouse/
Chrome DevTools. Medido duas vezes (antes e depois do deploy de hoje,
números bateram).

**Importante sobre o método:** medi sem estar logado (não guardo nem uso
seu PIN/token fora da hora combinada), então o número cobre o carregamento
do bundle (JS/CSS/fontes) de cada rota — que é o custo que domina sob rede
lenta — e não inclui o tempo de buscar seus dados reais no Firestore
depois. Na prática, pra quem já está logado, o tempo de dado some no meio
dessa mesma janela (o app busca os dados assim que o bundle carrega), mas
não tenho como provar o número exato sem reusar sua sessão.

| Tela | Tempo até `load` completo | Passou de 3s? |
|---|---|---|
| Home (`/inicio`) | ~4,9 s (4,86–5,07 s nas duas medições) | Sim |
| Finanças (`/financas`) | ~4,7 s (4,74–4,75 s nas duas medições) | Sim |

**O que passou de 3 segundos, recurso por recurso** (mesmos 3 arquivos nas
duas telas — são compartilhados por todo o app, carregados uma vez por
sessão):

| Arquivo | Tamanho | Tempo sob Slow 4G |
|---|---|---|
| `__common-*.js` (bundle compartilhado) | ~318 KB | ~4,3–4,4 s |
| `entry-*.js` (bootstrap do Expo Router) | ~266 KB | ~4,1–4,2 s |
| `_layout-*.js` (layout raiz) | ~185 KB | ~3,2–3,4 s |

O chunk específico de cada rota **não** passa de 3 s sozinho: `inicio.js`
(27 KB) carrega em ~0,8 s, `financas.js` (84 KB, com `react-native-svg`)
em ~1,9 s. O gargalo real são os **~770 KB de JS compartilhado** que toda
tela carrega antes de desenhar qualquer coisa — isso é o que faz tanto
Home quanto Finanças passarem de 3 s, não o código de cada tela em si.
Não mexi em nada disso ainda (é council de performance, não bug); fica
registrado pra decidir se vale a pena investir em reduzir esse bundle
compartilhado (lazy-load de bibliotecas pesadas, por exemplo).

## 6. O que ainda falta (não é bloqueador)

- Achado de UX, não é bug de dado: depois de operações feitas a partir da
  aba Metas (aportar/remover aporte), a aba Lançamentos às vezes não
  atualiza em tempo real sem um reload da página — o dado no Firestore
  está sempre certo (confirmado com reload toda vez), só o listener local
  não propaga.
- Expandir Fase 1 (Playwright nos emuladores) além do login: outros
  perfis, telas e temas.
- Sair / Trocar perfil não testados nesta sessão: exigiriam novo PIN seu
  pra eu continuar testando como Guilherme, e combinamos pedir isso só
  uma vez.
- "O que há de novo" (modal) não testado.

## 7. Itens que só você pode fazer

- Testar login no iPhone/computador (herdado da sessão anterior).
- Passo 5 (APK novo) e depois 6 e 7 da migração de segurança.

## 9. Cloudinary configurado e testado em produção (31/12/2026)

Você configurou as 2 variáveis na Vercel (Production): `EXPO_PUBLIC_CLOUDINARY_
CLOUD_NAME=abak8cy0` e `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET=zagoapp_fotos`
(preset Unsigned). Também adicionei as duas no `.env.local` (não é segredo,
são públicas por design do upload unsigned).

- **Redeploy**: disparado com um commit vazio (`e2e836d`), mesmo caminho dos
  outros deploys deste projeto (push no `main` → Vercel builda). Deploy
  confirmado com sucesso.
- **Achado no caminho**: logo depois do deploy terminar, o primeiro teste
  deu erro "O envio de foto ainda não foi ligado no site" (código
  `foto-sem-config`) mesmo com as variáveis certas no bundle (conferi
  baixando o JS direto do servidor). Esperei, recarreguei a página com
  navegação nova e funcionou — parece uma janela curta de cache do CDN da
  Vercel servindo o HTML/JS antigo logo após o deploy. Se isso acontecer de
  novo depois de um deploy, só dar um hard reload (Cmd+Shift+R) e esperar
  um pouco.
- **Teste de upload em produção**: entrei no Chrome como Guilherme (sessão
  já estava logada), troquei a foto de perfil por uma imagem de teste —
  `POST api.cloudinary.com/v1_1/abak8cy0/image/upload` voltou 200, a foto
  nova carregou com `f_auto,q_auto` certo. Confirma que o preset Unsigned
  está aceitando upload e o Firestore grava a URL nova (`photoUrl`).
- **Restaurei sua foto original** (os 2 gatos) usando o mesmo fluxo de
  upload do app (peguei o arquivo original pela URL antiga e subi de novo
  pelo app) — nada de mexer direto no Firestore. Confirmei com reload da
  página que ficou salvo. Checklist do Cloudinary (item 2 do PROGRESSO) está
  fechado.

## 8. Como reverter cada mudança deste ciclo

- Índice de `resumos` (`__name__` DESC): no Firebase Console, Firestore >
  Índices, excluir o índice composto de `resumos`. Não recomendo — volta
  o F06.
- Regras de `markets`/`priceItems` em `firestore.rules`: reverter o
  commit `0fbce39`/`7efd769` e republicar as regras.
- `components/telas/afazeres.tsx` (label "Data *"): reverter o commit
  `8d819a5` (mudança de uma linha).
- Textos de singular/plural (`MaisTela.tsx`, `ImportarCsvModal.tsx`,
  `LancamentosTela.tsx`): reverter o commit `2fe2729`.
