# Handoff — Prontidão para Produção da CAPI

**Data:** 2026-12-04
**Para retomar:** abra este arquivo em uma nova sessão e diga "continuar a partir do handoff de 2026-12-04".
**Estado:** Marco 1 em execução. Grupos 1, 2 e 3 entregues, commitados e enviados. Próximo: plano do grupo 5.

Este arquivo substitui o estado e as pendências do handoff de 2026-12-01. Aquele continua valendo como registro das decisões do dono (seção 5), das pesquisas de mercado (seção 7) e das preferências de trabalho (seção 9).

---

## 1. Documentos que valem hoje

| Arquivo                                                            | Papel                                                                                                              |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `docs/superpowers/specs/2026-12-01-prontidao-producao-design.md`   | Spec mestre, revisado em 2026-12-02 contra a `main`. Caminho A confirmado pelo dono. 12 grupos em 2 marcos         |
| `docs/superpowers/plans/2026-12-03-grupo-1-pagar-e-confirmar.md`   | Plano do grupo 1. Executado; os checkboxes do arquivo não foram marcados                                           |
| `docs/superpowers/plans/2026-12-04-grupo-2-cancelar-sem-travar.md` | Plano do grupo 2. Executado em 2026-12-04; os checkboxes do arquivo não foram marcados                             |
| `docs/superpowers/audits/2026-12-01-auditoria-prontidao.md`        | Os achados originais da auditoria, feita sobre o commit `22a7e6a`. Para o status atual de cada achado, vale o spec |

`.planning/HANDOFF.json` não serve para retomar este trabalho: é um checkpoint automático do GSD que aponta para a "Fase 36 — Design System", e `.planning/` está no `.gitignore`.

## 2. Onde o trabalho está

**Marco 1 — Apresentação (até 2026-12-24).** Ordem sugerida pelo spec: 1, 2, 3, 5, 4, 6.

| Grupo | Assunto                                     | Situação                                                       |
| ----- | ------------------------------------------- | -------------------------------------------------------------- |
| 1     | Pagar e ver a confirmação                   | Commitado em 2026-12-04                                        |
| 2     | Cancelar sem travar nem deixar reserva órfã | Commitado em 2026-12-04 (`0268486` a `2c0e081`)                |
| 3     | Guia e operadora                            | Commitado em 2026-12-04 (`f5ce7a3` a `dfa241e`)                |
| 5     | Saber quando algo falha                     | Sem plano                                                      |
| 4     | Deploy reproduzível                         | Sem plano; depende da conferência do Railway pelo dono (G4-00) |
| 6     | Fecho do marco                              | Sem plano                                                      |

**Marco 2 — Lançamento (antes de dinheiro real):** grupos 7 a 12, sem plano.

**Regra de execução:** um grupo por vez. Quem executa prepara a mudança e para; o dono testa e commita; só então começa o próximo grupo.

## 3. Grupo 1 — o que entrou

| Commit    | Item        | Mudança                                                                                              |
| --------- | ----------- | ---------------------------------------------------------------------------------------------------- |
| `8bd8591` | G1-01 (API) | Limite da consulta pública de reserva comporta o polling do checkout                                 |
| `5417e67` | G1-01 (web) | Checkout avisa quando a atualização do status falha                                                  |
| `746c272` | G1-02       | PIX com prazo cheio; reserva expira 5 minutos depois dele. O spec revisado entrou neste mesmo commit |
| `ba614f2` | G1-03       | Webhook confere pagamento atual, moeda e valor antes de confirmar                                    |
| `7d28d33` | G1-04       | Formulário de reserva envia chave de idempotência                                                    |

**Fecho do grupo 1, rodado em 2026-12-04 sobre `10a8da6`:**

| Verificação | API               | Web                                                                          |
| ----------- | ----------------- | ---------------------------------------------------------------------------- |
| Typecheck   | passou            | passou                                                                       |
| Lint        | passou, 21 avisos | não rodado (o lint geral do web já falhava com 25 erros; tratado no grupo 6) |
| Testes      | 997 de 997        | 286 de 286                                                                   |

Falta do fecho: a conferência manual do aviso do checkout no celular (largura 360 px) e a conferência no sandbox do Mercado Pago, que o plano deixou para o item G6-02.

## 4. Grupo 2 — o que entrou

Executado em 2026-12-04 com um subagente por task, revisão por task e uma revisão final do grupo. Nada foi commitado.

| Task | Item  | Mudança                                                                                                        | Arquivos de produto                                                     |
| ---- | ----- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 1    | G2-01 | Confirmação manual cancela o PIX pendente antes de confirmar; grava auditoria `booking.confirmed_manually`     | `services/payment.service.ts`, `modules/bookings/routes/admin.route.ts` |
| 2    | G2-02 | Bloqueio de dia enxerga horários `FULL` e recusa datas reservadas                                              | `modules/packages/routes/slots.route.ts` (rota `slots/block`)           |
| 3    | G2-05 | Token do link de cancelamento vence no início do passeio                                                       | `modules/bookings/booking.service.ts`                                   |
| 4    | G2-03 | Cancelamento em massa fecha os horários primeiro, tenta todas as reservas e devolve 502 se sobrar alguma ativa | `modules/bookings/cancel-future-slots.ts`                               |
| 5    | G2-04 | Cancelar horário já cancelado conclui o que faltou                                                             | `modules/packages/routes/slots.route.ts` (rota `DELETE slot`)           |

**Teste de integração com banco real (novo, Task 4):** `corepack pnpm -C apps/api run test:integration`. Precisa do Postgres do `docker-compose.yml` (`docker compose up -d postgres`) e do banco `turismo_test` (`docker exec turismo_postgres createdb -U turismo turismo_test`, uma vez). O schema é criado por `prisma migrate deploy` a cada execução. O teste se recusa a rodar em banco que não seja local e terminado em `_test`. Arquivos: `apps/api/vitest.integration.config.ts`, `apps/api/vitest.integration.setup.ts`, `apps/api/src/__integration__/cancel-slots.itest.ts`; o `tsconfig.json` da API passou a excluir esses testes do build.

**Fecho do grupo 2, rodado em 2026-12-04 na working tree:**

| Verificação          | API               | Web           |
| -------------------- | ----------------- | ------------- |
| Typecheck            | passou            | passou        |
| Lint                 | passou, 21 avisos | não rodado    |
| Testes unitários     | 1022 de 1022      | 286 de 286    |
| Testes de integração | 4 de 4            | não se aplica |

**Para commitar:** as Tasks 2 e 5 mexem nos mesmos dois arquivos (`slots.route.ts` e `packages.edit.routes.test.ts`), e o teste da Task 5 está no arquivo de integração criado pela Task 4. Separar esses commits exige `git add -p`. As mensagens sugeridas estão no fim de cada task do plano.

**Pendências abertas pelo grupo 2, para o dono decidir:**

1. **Repetir o cancelamento de um horário não tem caminho no painel.** O botão "Fechar" só aparece em horário aberto (`apps/web/app/[slug]/(painel)/painel/disponibilidade/page.tsx`), então a correção do G2-04 só é alcançável pela API. Contorno: cancelar a reserva pela página de Reservas, que estorna.
2. **Confirmação manual trava se o PIX já estiver cancelado ou expirado no Mercado Pago:** responde 502 em toda tentativa até a reserva expirar. Tratar o status `cancelled` como cancelamento bem-sucedido é uma linha, mas contraria o texto do spec; conferir no sandbox (G6-02) antes.
3. **Reserva paga em horário cancelado cuja data já passou** não é encontrada ao repetir o cancelamento em massa, e a repetição termina sem erro. O spec fala em "horários futuros".
4. **Janela na confirmação manual:** se o webhook `cancelled` chegar entre o cancelamento do PIX e a confirmação, a reserva expira e a rota responde 409.
5. **Cancelar um horário avulso** ainda responde 200 quando uma reserva pendente é paga no mesmo instante, e o estorno feito pela repetição não avisa o turista por e-mail.
6. **Webhook ignora pagamento aprovado em reserva confirmada à mão** (`paymentId` nulo). Vale uma linha no grupo 7.

Conferência no sandbox do Mercado Pago (cancelar PIX pendente; estorno de pagamento não aprovado) fica no item G6-02.

## 4.1 Grupo 3 — o que entrou

Executado em 2026-12-04 com um subagente por task, revisão por task e uma revisão final do grupo. Commitado pelo dono em 2026-12-04 (`f5ce7a3`, `78c2802`, `39a9349`, `dfa241e`).

| Task | Item  | Mudança                                                                                                                          | Arquivos de produto                                                                                                                                                                           |
| ---- | ----- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | G3-01 | Tenant `independente` nasce aprovado; migration de dados aprova o que já existe                                                  | `apps/api/src/modules/guide-signup/guide-signup.routes.ts`, `apps/api/prisma/migrations/20261204000000_approve_independente_tenant/`                                                          |
| 2    | G3-02 | Operadora não aprovada recebe 403 ao publicar e some da busca, da lista da operadora, da página do roteiro e da lista do destino | `apps/api/src/modules/packages/package-visibility.ts`, `routes/crud.route.ts`, `routes/search.route.ts`, `routes/public.route.ts`, `apps/api/src/modules/destinations/routes/public.route.ts` |
| 3    | G3-03 | `/minha-conta` sem sessão vai para `/login`; slug vazio nunca gera `//login`                                                     | `apps/web/middleware.ts`                                                                                                                                                                      |
| 4    | G3-04 | Painel de disponibilidade agrupa os horários pela data de São Paulo                                                              | `apps/web/app/[slug]/(painel)/painel/disponibilidade/page.tsx`                                                                                                                                |

**Fecho do grupo 3, rodado em 2026-12-04 na working tree:**

| Verificação          | API               | Web                                                                                                                         |
| -------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Typecheck            | passou            | passou                                                                                                                      |
| Lint                 | passou, 21 avisos | só nos arquivos tocados; a pasta de disponibilidade tem 3 erros `react-hooks/set-state-in-effect` que já existiam (grupo 6) |
| Testes unitários     | 1030 de 1030      | 296 de 296                                                                                                                  |
| Testes de integração | 4 de 4            | não se aplica                                                                                                               |

Falta do fecho: a conferência manual em 360 px (`/minha-conta` deslogado; horário das 22h no painel, na lista e no calendário).

**Pendências abertas pelo grupo 3, para o dono decidir:**

1. **Tenant `independente` PENDING não se corrige sozinho.** A migration roda uma vez. Se o tenant for criado PENDING depois dela (instância antiga no ar durante o deploy, banco restaurado), os roteiros dos autônomos ficam invisíveis e o guia leva 403 ao publicar. Correção barata: o cadastro de guia aprovar o tenant quando o encontrar não aprovado. Não foi feita por ir além do texto do spec.
2. **Criar horário usa o fuso do navegador; o agrupamento usa São Paulo.** Guia em Manaus que cria 23h30 no dia 10 vê o horário no dia 11. Não é regressão. Correção: montar o `startsAt` com `-03:00` e formatar a hora em `America/Sao_Paulo`.
3. **Fora do alcance do G3-02:** roteiros no perfil público do guia, leitura pública de horários, favoritos e a aprovação de pedido de publicação pela equipe da plataforma não conferem a operadora. A reserva continua barrada.
4. **Calendário e painel do dia sem teste automático:** os testes novos do G3-04 cobrem só a lista por dia.
5. **Teste do G3-02 confere a forma da consulta, não o efeito** (Prisma mockado). Um caso no teste de integração fecharia isso.

## 4.2 Próximo passo

1. Grupo 3 commitado e enviado em 2026-12-04.
2. Escrever o plano do grupo 5 (Saber quando algo falha), o próximo na ordem do spec (1, 2, 3, 5, 4, 6).

## 5. Pendências do dono

**Fora do código (spec, seções 6 e 11):**

- **M0-01** Rotacionar a senha do Postgres no Railway. A connection string está no commit `2241f18`, alcançável a partir de `main`.
- **M0-03** Zerar os dados de teste e cadastrar o conteúdo de lançamento. Falta definir como limpar e como carregar.
- Railway: qual config e Dockerfile a API usa; se o `prisma migrate deploy` rodou no último deploy; variáveis de build do web; backups; réplicas.
- Mercado Pago: URL de webhook e tópico `payment` cadastrados; credenciais de produção.

**Decisões em aberto (spec, seção 10). Nenhuma bloqueia os grupos 1 a 6:**

- **D1** Taxa da plataforma. Proposta de 10% por cima do preço do guia; resposta do dono em 2026-12-02: ainda não.
- **D2** Regra de reembolso. Três opções na seção 10 do spec. Bloqueia o texto do e-mail de cancelamento (G2-05) e o grupo 7.
- **D3** Fluxo de aprovação de roteiros, em revisão pelo dono. Bloqueia o grupo 11.

## 6. Documentos desatualizados

- `CLAUDE.md` ainda diz "Ready to begin Phase 1", lista 4 módulos (hoje são 21) e cita a role ATENDENTE, que não existe mais.
- `.planning/STATE.md` está meses atrás do código.
- O handoff de 2026-12-01 diz "nenhum código de produto foi alterado" e "spec não aprovado"; as duas coisas mudaram.

## 7. Estado do repositório em 2026-12-04

- `main` local igual a `origin/main`, em `b130f99` (mais o commit desta atualização do handoff, quando for feito).
- Sem commit: só esta atualização do handoff. Alguns arquivos aparecem como modificados apenas por diferença de fim de linha (sem nenhuma linha alterada).
- O contêiner `turismo_postgres` ficou rodando, com o banco `turismo_test` criado.
- `.planning/HANDOFF.json` aparece como modificado (checkpoint automático do GSD).
- `apps/web/app/[slug]/(painel)/painel/roteiros/page.tsx` aparece como modificado, mas é só diferença de fim de linha.
- `docs/auditoria-mvp-2026-11-14.md` e a pasta `.playwright-mcp/` estão sem rastreamento.

## 8. Para continuar em outra máquina

O que vem pelo `git clone`/`git pull`: todo o código dos grupos 1 a 3, o spec, os planos e este handoff. O que **não** vem e precisa ser refeito:

- **Variáveis de ambiente:** `apps/api/.env` e `apps/web/.env.local` não estão no repositório. Copiar da máquina atual ou recriar a partir de `apps/api/.env.example` e `apps/web/.env.example`. O `DATABASE_URL` do `.env` da API **não é banco de teste**: nenhum teste nem `prisma migrate` deve rodar contra ele.
- **Ferramentas:** Node 22.12 ou mais novo e Docker. Se o `pnpm` não estiver no PATH, usar `corepack pnpm` (o projeto fixa `pnpm@10.32.1`). Depois do clone: `corepack pnpm install`.
- **Banco de teste de integração:** `docker compose up -d postgres` e, uma vez, `docker exec turismo_postgres createdb -U turismo turismo_test`.
- **Como rodar as verificações:**
  - API: `corepack pnpm -C apps/api run typecheck`, `corepack pnpm -C apps/api run lint`, `cd apps/api && corepack pnpm exec vitest run`, `corepack pnpm -C apps/api run test:integration`.
  - Web: `corepack pnpm -C apps/web run typecheck`, `cd apps/web && corepack pnpm exec vitest run`.
  - `corepack pnpm -C apps/api exec vitest ...` não funciona; é preciso entrar na pasta do app.
- **Preferências de trabalho do dono:** seção 9 do handoff de 2026-12-01. As que mais pesam: nunca commitar (o dono commita), respostas em PT-BR, um grupo por vez, `git fetch` antes de diagnosticar qualquer coisa de deploy.
- **Fica só na máquina antiga, sem fazer falta:** a pasta `.superpowers/` (rascunhos e relatórios da execução dos grupos 2 e 3), `.planning/`, a memória local do Claude Code e um `git stash` antigo (`wip-antes-do-pull-2026-11-24`). Se esse stash ainda tiver algo de valor, resolver antes de trocar de máquina. `docs/auditoria-mvp-2026-11-14.md` está sem rastreamento: só viaja se for commitado.

**Para retomar:** abrir este arquivo e pedir o plano do grupo 5 (Saber quando algo falha).
