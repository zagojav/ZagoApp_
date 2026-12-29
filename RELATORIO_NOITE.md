# Relatório da noite (29/12/2026)

Resumo em uma frase: o app ficou seguro de verdade (cada pessoa entra com o próprio login), ganhou Finanças, Compras melhorado com importação de CSV, Ajuda e painel "Hoje", e passou por uma auditoria com mais de 15 correções. Tudo está no ar em https://zago-app.vercel.app. **Faltam testes seus no celular**, porque eu não tenho o PIN de ninguém e não consigo entrar como um perfil real.

---

## 1. O que foi feito, bloco por bloco

### Correções pedidas durante o dia
- **PIN do Vander:** a regra do banco lia o campo `photoUrl`, que não existe para quem nunca subiu foto, e isso virava "sem permissão". Corrigido. A Renata tinha o mesmo problema.
- **Botão "Trocar perfil"** em todas as telas de PIN, com cor da paleta, 44 px e voltar do Android.
- **Cor de erro por perfil** com contraste AA, conferida pelo script `scripts/cor-erro.js`.
- **Foto de perfil do seu pai:** o site foi publicado sem as variáveis do Cloudinary, e a tela mostrava a mensagem técnica com o nome delas. Além disso, no navegador a foto era enviada num formato errado. Corrigi o código. **Falta você criar 2 variáveis na Vercel** (seção 7).

### Bloco A: segurança (Fase 0, passos 1 a 4 no ar)
- **Passo 1:** rotas no servidor `/api/perfis`, `/api/entrar`, `/api/criar-pin` e `/api/alterar-pin`, em São Paulo (gru1), na mesma cidade do banco.
- **O PIN agora fica guardado no servidor** com hash forte (scrypt com sal), numa coleção que o app não consegue ler.
- **Limite de tentativas:** 5 erros bloqueiam o perfil por 15 min, e 15 erros bloqueiam o IP por 15 min. O IP é guardado só como hash.
- **Passo 2:** os 6 PINs foram migrados sem ninguém redigitar.
- **Passo 3:** regras de transição publicadas.
  - Finanças: só o próprio perfil.
  - Lembretes, Minhas Tarefas e Calendário: só o dono.
  - Listas, Pets e Afazeres: a família.
  - O APK antigo, que entra anônimo, continua funcionando até o passo 7.
- **Passo 4:** o app (web e iPhone) entra com o token do perfil.
  - Uma sessão anônima antiga é encerrada, então a pessoa digita o PIN uma vez.
  - Telas internas sem login voltam para a seleção.
  - Configurações troca o PIN pelo servidor.
- **Passo 6 preparado e não executado:** backup em `C:\Users\Guilherme\ZagoApp_backups\backup-users-2026-12-29.json` (fora do projeto e do git; tem hashes, não compartilhe) e script `scripts/fase0/passo6-remover-pinhash.cjs`. Sem `--confirmar`, ele só mostra o que faria.
- **Passos 5 e 7:** parados, como você pediu (seção 7).

### Bloco B: auditoria (detalhes na seção 2)
### Bloco C: Finanças (aba no menu de todos os perfis)
- **Resumo:** "Sobrou no mês" em destaque e "pode gastar R$ X por dia". Cartões Entrou, Saiu e A pagar em 7 dias. Rosca por categoria, barras de 6 meses, comparação com o mês anterior, seletor de mês, olho de privacidade e alertas.
- **Lançar:** teclado grande, parcelas de 2 a 24 (o resto em centavos vai na última), repetir todo mês e Desfazer por 5 s. Um gasto leva 3 toques.
- **Lançamentos:** extrato por dia, busca, filtros, editar e excluir (pergunta o escopo nas parcelas) e **visão Planilha** com exportação para CSV.
- **Planejar:** 50/30/20, envelopes, pague-se primeiro, base zero e simulador bola de neve x avalanche.
- **Metas:** reserva de emergência, viagem, carro, livre, desafio das 52 semanas e aportes.
- **Mais:** contas e cartões (fatura, fechamento), categorias, contas a pagar com selos, exportar JSON/CSV, apagar tudo (com dupla confirmação) e preferências.
- **Onboarding** de 3 passos, que pode ser pulado.
- **Dados:** em centavos inteiros. O resumo do mês é atualizado na mesma gravação do lançamento, de forma atômica.

### Bloco D e F: nunca ficar perdido, e o dia a dia
- **Painel "Hoje"** na Home: afazeres do dia, lembretes atrasados ou de hoje, compras pendentes e anotações de pets de hoje.
- **Aviso na Home** de lembrete atrasado (o iPhone não tem push).
- **Central de Ajuda** com busca, "Começar aqui" com checklist, tours na primeira vez de cada seção, "?" nos termos técnicos, busca global (Ctrl+K no computador, lupa no celular) e "O que há de novo".

### Bloco E: Compras para o seu pai
- **Importar CSV** (arquivo, celular ou texto colado):
  - aceita o CSV do Excel brasileiro (; ou , e acentos do Windows) e preço vira centavos;
  - pré-visualização com erro por linha, tratamento de duplicados, lista nova ou atual, gravação em lotes com barra e "Desfazer importação" por 60 s;
  - modelo de CSV e exportação no mesmo formato, protegida contra fórmula do Excel.
- **No mercado:** modo "Estou no Mercado", preço por item, total estimado, favoritos e recentes, aviso de duplicado, compartilhar no WhatsApp e agrupar por corredor ou por rede.
- **Preço por rede** (Sonda, Assaí, Barbosa, São Vicente e outras): sugere a mais barata e tem uma lupa que busca o produto.

### Bloco G: validação final (seção 5)

---

## 2. O que foi arrumado (bug, causa, correção)

| Bug | Causa | Correção |
|---|---|---|
| Vander não salvava o PIN | Regra lia `photoUrl` inexistente | `.get('photoUrl', null)` + teste de regressão |
| "Erro louco" ao trocar foto | Site sem variáveis do Cloudinary; envio web com formato errado | Mensagem amigável + código; foto vira arquivo de verdade na web |
| Erro React #418 em todas as páginas | Sem `cleanUrls`, toda rota recebia o HTML da página inicial; rotas duplicadas (afazeres, pets, listas) | `cleanUrls`, telas movidas para `components/telas`. Conferido: console limpo em produção |
| Salvar nas telas pessoais fechava o modal mesmo com erro | Sem tratamento de erro, código repetido 6 vezes | Uma tela só, com trava de toque duplo e limite de 10 s |
| Qualquer perfil abria a tela pessoal ou o calendário de outro pela URL | Rota pública | Removida; a Home monta a do perfil logado |
| Calendário abria sempre em janeiro de 2026 | Data fixa no código | Abre no mês atual |
| Anotação de pet sumia quando duas pessoas anotavam juntas | Regravava a lista inteira | Gravação que só acrescenta ou remove |
| 3 conexões iguais abertas para Afazeres | Cada componente abria a sua | Conexão compartilhada |
| Mensagens cruas do Firebase em inglês | Mostrava `error.message` | Mensagem amigável e código pequeno |
| Contraste abaixo de AA (texto secundário, botões da Renata, rosa da Emanuella) | Token errado para o fundo | Token certo da própria paleta. **Visível:** cabeçalho e menu da Emanuella usam o rosa mais fechado dela; botões da Renata têm texto azul-escuro |
| Editar "esta e as próximas" parcelas apagava as anteriores | Bug achado pelo teste de Finanças | Corrigido antes de publicar |
| Cache dos arquivos do site: 0 segundos | Sem cabeçalho | Cache de 1 ano só para arquivos com hash |

---

## 3. O que melhorou por perfil
- **Todos:** login próprio e seguro, Finanças privadas, painel Hoje, Ajuda, busca e "Começar aqui".
- **Vander:** PIN funcionando; Compras com CSV, preço por rede e WhatsApp; a foto volta a funcionar depois das variáveis do Cloudinary.
- **Emanuella e Renata:** contraste corrigido.
- **Lucas:** conferido; o preto e branco já passava.

---

## 4. Decisões que tomei sem perguntar
1. **Limite de tentativas:** 5 por perfil e 15 por IP (sua decisão), porque a família usa o mesmo Wi-Fi.
2. **Hash do PIN:** `scrypt(sha256(PIN))`, para migrar sem ninguém redigitar.
3. **O token do perfil de teste não tem a marca `familia`.** Ele foi apagado no fim do teste, e conferi que os 6 perfis ficaram intactos.
4. **Deploy de teste sem domínio:** a Vercel só tem as variáveis em Production, então usei um deploy de produção que não assume o endereço `zago-app.vercel.app`.
5. **Passo 4 promovido:** os 3 gates passaram (regras 17/17, rotas em produção 25/25, a Renata tem PIN). Eu não conseguia testar o login real sem um PIN.
6. **Minhas Tarefas e Calendário só do dono** (sugestão da auditoria), como em Lembretes.
7. **Regras de Finanças por documento e com validação,** em vez de um curinga.
8. **Rotas `/pessoal/<nome>` e as cópias de calendário removidas,** porque deixavam um perfil abrir o de outro (motivo de segurança).
9. **Links de busca das redes:** nenhum formato de busca dos sites foi confirmado, então a lupa faz uma busca no Google limitada ao site da rede.
10. **Bibliotecas novas:** só `react-native-svg`, `expo-document-picker`, `expo-file-system` e `expo-sharing`, nas versões do SDK 54. A única removida foi `gh-pages`.

---

## 5. Testes e gates
| Gate | Resultado |
|---|---|
| tsc | 0 erros |
| lint | 0 erros |
| Testes unitários (dinheiro, parcelas, fatura, fuso, resumos, simuladores, alertas, CSV, busca, Hoje, contraste) | **296 de 296** |
| Testes de interface (renderização) | **13 de 13** |
| Regras no emulador (A não lê B, sem token nada lê, finanças, compras) | **54 de 54** |
| Ponta a ponta das rotas em produção (perfil de teste) | **25 de 25** |
| Build web (`expo export`) | ok, sem rota duplicada |
| Deploy na Vercel | Ready; `/`, `/profile-select`, `/listas`, `/financas`, `/ajuda`, `/comecar` e `/api/perfis` com 200 |
| Compressão | Brotli ativo |
| #418 | sumiu da produção |
| Página de seleção | 0,2 s para responder |

---

## 6. Pela metade ou não feito
- **Sem login real:** nenhuma tela interna foi aberta logada. Finanças, Compras, Hoje e Ajuda foram testados só por testes automáticos.
- **Finanças:**
  - a busca e o saldo do dia usam só os lançamentos já carregados do mês;
  - não dá para deslizar para excluir (exclui pela tela de edição);
  - aportes de meta não viram lançamento;
  - editar ou excluir precisa de internet.
- **Compras:**
  - o CSV importado com preço ainda não entra no histórico de preços;
  - não dá para editar ou remover redes;
  - os links de busca das redes não foram confirmados.
- **Hoje:** o painel ainda não mostra "Contas a vencer" de Finanças (o componente está pronto, falta ligar). A busca global ainda não procura lançamentos.
- **Notificação local no Android:** não feita, porque o serviço atual não agenda por data.
- **Aviso do celular:** o painel Hoje usa o fuso de São Paulo, o resto do app usa a hora do aparelho.
- **Documento estranho:** existe um documento solto em `users` (`X58qZSefVq3YjHgzTlWi`, só com o campo "_"). Não apaguei.
- **Bloqueado pelo custo zero:**
  - Open Finance (sincronização com banco): a versão viável é lançar à mão e importar CSV;
  - push no iPhone: a versão viável são avisos dentro do app;
  - backup agendado: a versão viável é exportar JSON.

---

## 7. PENDENTE DO ZAGO (passo a passo)

**A. Testar o login novo (urgente, uns 5 minutos)**
1. No iPhone, abra o app. Ele vai pedir o PIN de novo uma vez, e isso é esperado.
2. Entre no seu perfil e abra Listas, Pets, Afazeres, Finanças e Ajuda.
3. Em Configurações, troque o PIN e entre com o novo.
4. Peça para cada pessoa entrar uma vez.
5. **Se der errado:** Vercel, projeto zago-app, Deployments, abra `zago-p11cy1y2k`, menu **...**, **Promote**. O app volta para o login antigo em segundos, e as regras aceitam os dois.

**B. Foto de perfil (Cloudinary)**
1. Abra https://console.cloudinary.com. Na engrenagem (**Settings**), vá em **Upload**, depois **Upload presets**.
2. Copie o nome de um preset com **Signing mode: Unsigned**. Se não houver, clique em **Add upload preset**, escolha **Unsigned** e salve.
3. Confirme o **Cloud name** no painel inicial. Pela URL da sua foto, deve ser `dwgk5yfu`.
4. Abra https://vercel.com, projeto **zago-app**, **Settings**, **Environment Variables**. Crie, marcando só **Production**:
   - `EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME` = o cloud name;
   - `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET` = o nome do preset.

   Elas não são segredo.
5. Em **Deployments**, no último deploy, menu **...**, **Redeploy**. Ou me passe o nome do preset que eu faço tudo.

**C. Passo 5: APK novo (parada obrigatória)**
1. Na pasta do projeto: `npx eas-cli login` e depois `npx eas-cli build -p android --profile production`.
2. Confira se o EAS tem as variáveis `EXPO_PUBLIC_*` (Firebase e Cloudinary) em https://expo.dev, no projeto, em **Environment variables**.
3. Instale o APK novo em **todos** os Androids da família.
4. Até lá, o APK antigo continua funcionando, mas **não abre Finanças**, porque Finanças exige o login novo.

**D. Passo 6 (depois do C):** me diga "todos os Androids atualizaram" e eu rodo o script com o backup que já existe.

**E. Passo 7 (depois do D):** eu desligo o anônimo nas regras e você vai em https://console.firebase.google.com, projeto zagoapp, **Authentication**, **Sign-in method**, **Anônimo**, desliga a chave e clica em **Salvar**.

**F. Testar no celular:**
- Finanças: lançar um gasto, ver no Resumo, editar e excluir.
- Compras: importar um CSV pelo iPhone, modo "Estou no Mercado" e compartilhar no WhatsApp.
- Rede lenta: no computador, Chrome, DevTools, Network, Slow 4G.

---

## 8. Riscos que continuam e como reverter
| Mudança | Risco | Como reverter |
|---|---|---|
| Login por token (passo 4) | Se algo no login real falhar, a família não entra pelo iPhone | Promote do deploy `zago-p11cy1y2k` (ver 7A) |
| Regras do Firestore | Uma tela pode receber "sem permissão" | `git revert` do commit da regra + `npx firebase-tools deploy --only firestore:rules` |
| Auditoria, Finanças, Compras, Ajuda | Bug visual em tela que não pude abrir logado | Promote de um deploy anterior: Compras `zago-e2ps3yed1`, auditoria `zago-2t2grvwl9`, Finanças `zago-euotajx7t`, Ajuda e Hoje `zago-al72593z7` |
| Hash ainda em `users` (até o passo 6) | Quem está logado na família ainda lê o sha256 do PIN dos outros | Passo 6 |
| Anônimo ligado (até o passo 7) | Qualquer pessoa com a config pública ainda entra anônima e lê Listas, Pets e Afazeres (Finanças não) | Passo 7 |
| PIN de 4 dígitos | 10 mil combinações | O limite de tentativas torna o ataque muito lento |

---

## 9. Sugestões para depois
1. Ligar "Contas a vencer" de Finanças no painel Hoje e lançamentos na busca global.
2. Ao terminar o "Estou no Mercado", oferecer registrar o gasto em Finanças.
3. Restringir editar e apagar Afazeres a quem criou, depois do passo 7.
4. Vercel Speed Insights (gratuito) para medir o app na mão da família.
5. Notificação local no Android para lembretes, com agendamento por data.

## Checklist dos 31 pontos (resumo)
- **Feito:**
  - 1 skeleton nas telas novas;
  - 3 conexão compartilhada;
  - 4 debounce;
  - 5 cursor de 30;
  - 6 CDN da Vercel confirmado;
  - 8 mapas carregados uma vez;
  - 9 Brotli confirmado;
  - 10 resumo por mês no lugar de Redis;
  - 11 gh-pages removido;
  - 12 timeout de 10 s;
  - 14 otimista com reversão;
  - 16 leituras em paralelo;
  - 17 índices publicados;
  - 18 log `[API]` com latência e sem dado pessoal;
  - 19 gru1;
  - 20 build estático com dados no cliente;
  - 21 sem script de terceiro;
  - 23 FlatList virtualizada;
  - 24 documentos enxutos;
  - 25 Admin SDK reaproveitado;
  - 26 memo e keys estáveis;
  - 27 cache de 1 ano com hash;
  - 28 funções sem estado.
- **13:** não se aplica, porque não há IA.
- **Parcial:**
  - 2 imagens: o Cloudinary ainda não usa `f_auto`;
  - 15 lazy loading: só o nativo;
  - 22 divisão de JS: a biblioteca de gráfico entra no pacote geral.
- **Pendente:**
  - 29 fontes: usa as do sistema, então não se aplica;
  - 30 Speed Insights: sugestão 4;
  - 31 testes reais no iPhone, no Android e em Slow 4G: seção 7F.
