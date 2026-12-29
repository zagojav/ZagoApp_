# PROGRESSO (noite de 29/12/2026)

Arquivo para retomar o trabalho se o contexto reiniciar. Relatório final: RELATORIO_NOITE.md.

## Feito
- PIN do Vander: regra lia `photoUrl` inexistente (corrigido e publicado).
- Botão "Trocar perfil" único nas telas de PIN; cor de erro AA por perfil (`theme.erro`).
- Fase 0, passo 1: rotas /api (perfis, entrar, criar-pin, alterar-pin), gru1, rewrite sem engolir /api.
- Limite: 5 erros por perfil, 15 por IP, bloqueio de 15 min.
- Fase 0, passo 2: 6 PINs migrados para `segredos_pin` (scripts/fase0/migrar-segredos.cjs).
- Fase 0, passo 3: regras de transição publicadas; 17 testes no emulador (npm run test:regras).
- Teste ponta a ponta em produção com perfil de teste: 25/25 (scripts/fase0/teste-token.cjs).
- Foto de perfil: erro amigável + envio na web corrigido. FALTA o Zago criar as variáveis do Cloudinary na Vercel.

## Em andamento
- Fase 0, passo 4 (branch bloco-a-passo4): app entra por token. Testando no deploy sem domínio.

## Pendente
- Passo 5 (APK novo) e passo 7 (desligar anônimo): PARADAS OBRIGATÓRIAS.
- Passo 6: preparar backup de users + script (não executar antes do passo 5).
- Blocos B, C, D, E, F, G.
