# Grupo 6b — Correções rápidas antes do lançamento

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar seis falhas pequenas que podem causar problema real no lançamento: validade do PIX, prazo do art. 49, devolução fora do fluxo, confirmação manual travada, dados pessoais no Sentry do site e job sem alerta.

**Architecture:** Mudanças locais em rotas e serviços já existentes da API (Fastify + Prisma) e na configuração do Sentry do site (Next.js). Uma coluna nova (`Booking.confirmedAt`) com migração escrita à mão. Nenhum fluxo novo de tela.

**Tech Stack:** Fastify 5, Prisma 7, Vitest, `mercadopago` 2.12, `@sentry/node` 8 (API), `@sentry/nextjs` 11 (site).

**Spec:** `docs/superpowers/2026-12-05-alinhamento-estrutura-juridica.md` (seção 4.4, art. 49; grupo J7) e `docs/superpowers/2026-12-04-handoff-prontidao-producao.md` (pendência 2 da confirmação manual).

## Global Constraints

- **Sem commits:** o dono testa e commita; cada tarefa termina com os testes verdes, não com commit.
- **Banco:** o `DATABASE_URL` de `apps/api/.env` aponta para o banco da Railway. Não rodar `prisma migrate dev`, `migrate deploy`, `db push`, `seed`, `test:integration` nem SQL. A migração é escrita à mão; só `prisma generate` é permitido.
- **Sem chamadas reais** ao Mercado Pago, Resend ou Sentry: tudo mockado nos testes.
- Mensagens de erro e de log em português; IDs são CUID.
- Testes da API: `cd apps/api && pnpm vitest run <arquivo>`. Do site: `cd apps/web && pnpm vitest run <arquivo>`.
- Fechamento de cada tarefa: `pnpm typecheck` e `pnpm lint` sem erro no app tocado.

## Review Focus

1. Variável `BOOKING_EXPIRY_MINUTES=30` já gravada na Railway: o PIX precisa sair com 31 mesmo assim (Tarefa 1).
2. Reserva antiga, confirmada antes da coluna nova (`confirmedAt` nulo): o prazo de 7 dias continua contando de `createdAt` (Tarefa 2).
3. Devolução que a própria CAPI fez (reserva já `CANCELLED`) chegando pelo webhook como `refunded`: não pode estornar de novo nem alertar (Tarefa 4).
4. `refunded` de um pagamento antigo (repagamento trocou o `paymentId`): não pode cancelar a reserva atual (Tarefa 4).
5. Link de cancelamento com `?token=` em breadcrumb de navegação do site: o token não pode chegar ao Sentry (Tarefa 5).

---

### Task 1: PIX com no mínimo 31 minutos

O Mercado Pago aceita `date_of_expiration` entre 30 minutos e 30 dias a partir da emissão. O vencimento é calculado antes da chamada, então 30 exatos chega abaixo do mínimo.

**Files:**

- Create: `apps/api/src/shared/utils/pix-expiry.ts`
- Test: `apps/api/src/shared/utils/pix-expiry.test.ts`
- Modify: `apps/api/src/modules/bookings/routes/create.route.ts:107`, `apps/api/src/modules/bookings/routes/repay.route.ts:106`, `apps/api/src/shared/env.ts:37` (default 31), `apps/api/.env.example:56` (31)
- Test: `apps/api/src/__tests__/bookings-create.test.ts:672` (o teste "A-4" passa a usar `'45'` e esperar `45`)

**Interfaces:**

- Produces: `export const MIN_PIX_EXPIRY_MINUTES = 31` e `export function pixExpiryMinutes(): number`, que lê `process.env.BOOKING_EXPIRY_MINUTES` e devolve `Math.max(31, valor)`; valor ausente ou não numérico → 31.

- [ ] **Step 1: Testes que falham** em `pix-expiry.test.ts`:
  - sem a variável → `31`;
  - `'30'` → `31`;
  - `'45'` → `45`;
  - `'abc'` → `31`.
    No teste "A-4": com `'45'`, `pixInput.expiresInMinutes` é `45`. Teste novo no mesmo arquivo: com `'30'`, `pixInput.expiresInMinutes` é `31`.
- [ ] **Step 2:** Rodar os dois arquivos de teste e ver a falha.
- [ ] **Step 3:** Implementar `pixExpiryMinutes` e trocar as duas leituras `Number(process.env.BOOKING_EXPIRY_MINUTES ?? '30')` por `pixExpiryMinutes()`. Default 31 em `env.ts` e `.env.example`.
- [ ] **Step 4:** Rodar os testes: PASS.

---

### Task 2: Art. 49 contado da confirmação do pagamento

**Files:**

- Modify: `apps/api/prisma/schema.prisma` (model `Booking`: `confirmedAt DateTime?` logo depois de `expiresAt`)
- Create: `apps/api/prisma/migrations/20261205000000_booking_confirmed_at/migration.sql` com exatamente `ALTER TABLE "Booking" ADD COLUMN "confirmedAt" TIMESTAMP(3);`
- Modify: `apps/api/src/modules/webhooks/webhooks.routes.ts:177` e `:240` (`confirmedAt: new Date()` junto de `status: 'CONFIRMED'`)
- Modify: `apps/api/src/modules/bookings/routes/admin.route.ts:238-243` (idem, nos dois ramos do `data`)
- Modify: `apps/api/src/modules/bookings/routes/cancel.route.ts:71-73` (o prazo conta de `booking.confirmedAt ?? booking.createdAt`; comentário: "7 dias a contar da confirmação do pagamento")
- Test: `apps/api/src/__tests__/self-service.test.ts`, `apps/api/src/modules/webhooks/webhooks.flow.test.ts`, `apps/api/src/__tests__/bookings-confirm.test.ts`

**Interfaces:**

- Produces: `Booking.confirmedAt: Date | null`, gravado em toda transição para `CONFIRMED`.

- [ ] **Step 1: Testes que falham:**
  - `self-service.test.ts`: `createdAt` há 8 dias, `confirmedAt` há 6 dias, passeio daqui a 10 horas → cancelamento aceito (200).
  - `self-service.test.ts`: `createdAt` há 8 dias, `confirmedAt: null`, passeio daqui a 10 horas → 422 "menos de 24h" (comportamento atual preservado).
  - `webhooks.flow.test.ts`: em "pending seguido de approved…" e "EXPIRED com horário livre → reativa…", o `data` do `updateMany` contém `confirmedAt: expect.any(Date)`.
  - `bookings-confirm.test.ts`: em "PENDING → confirma…", o `data` contém `confirmedAt: expect.any(Date)`.
- [ ] **Step 2:** Rodar os três arquivos e ver as falhas.
- [ ] **Step 3:** Schema, migração, `pnpm prisma generate` (só generate) e as três gravações mais a regra do cancelamento.
- [ ] **Step 4:** Rodar os três arquivos: PASS. `pnpm typecheck`.

---

### Task 3: Confirmação manual com PIX já cancelado no Mercado Pago

Hoje, se `cancelPixPayment` falha porque o PIX já está cancelado (por exemplo, por expiração), a rota responde 502 em toda tentativa.

**Files:**

- Modify: `apps/api/src/modules/bookings/routes/admin.route.ts:212-234`
- Test: `apps/api/src/__tests__/bookings-confirm.test.ts`

**Interfaces:**

- Consumes: `getPaymentStatus(paymentId): Promise<string | null>` (já existe).

- [ ] **Step 1: Testes que falham:**
  - `cancelPixPayment` rejeita e `getPaymentStatus` devolve `'cancelled'` → 200; `updateMany` com `paymentId: null`; auditoria com `previousPaymentId` igual ao id antigo e `paymentKept: false`.
  - Mesmo caso com `'rejected'` → mesmo resultado.
  - O teste "a consulta ao pagamento também falha → 502" continua passando.
- [ ] **Step 2:** Rodar e ver a falha.
- [ ] **Step 3:** No `catch`: status `'cancelled'` ou `'rejected'` → `previousPaymentId = booking.paymentId` e segue; `'approved'` → `paymentKept = true` (como hoje); qualquer outro → 502 (como hoje).
- [ ] **Step 4:** Rodar: PASS.

---

### Task 4: Devolução e disputa feitas fora do sistema (J7)

Devolução pelo painel do Mercado Pago, contestação no cartão ou disputa aberta pelo pagador chegam pelo webhook como `refunded`, `charged_back` ou `in_mediation`. Hoje o webhook ignora esses status e a reserva continua paga.

**Files:**

- Modify: `apps/api/src/modules/bookings/cancel-booking.ts` (terceiro parâmetro opcional)
- Modify: `apps/api/src/modules/webhooks/webhooks.routes.ts` (função nova e dois ramos no passo 7)
- Test: `apps/api/src/modules/webhooks/webhooks.flow.test.ts` (describe novo "devolução e disputa fora do fluxo"), `apps/api/src/__tests__/self-service.test.ts` (o cancelamento normal continua estornando)

**Interfaces:**

- Produces: `cancelBooking(booking, log, opts?: { refund?: boolean }): Promise<void>`; `refund` padrão `true`. Com `false`, não chama `refundPayment` e faz o resto igual.
- Produces (interno ao webhook): `handleReversedPayment(app, booking, paymentId, status: 'refunded' | 'charged_back' | 'in_mediation'): Promise<void>`.

Regras:

| Situação                                                                                  | O que acontece                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `booking.paymentId !== paymentId`                                                         | Nada                                                                                                                                                                                                                                                                                               |
| Reserva `CANCELLED` ou `EXPIRED`                                                          | Nada (a devolução foi feita pela própria CAPI)                                                                                                                                                                                                                                                     |
| `refunded` ou `charged_back` em reserva `CONFIRMED`                                       | `cancelBooking(booking, app.log, { refund: false })`, libera a vaga; `AppError` 409 é engolido; auditoria `booking.payment-reversed` com `{ paymentId, status }`; `notifyBookingEvent(..., 'cancelled')`; `Sentry.captureMessage('[webhook] Pagamento devolvido fora do fluxo', { level: 'warning' | 'error' para charged_back, extra: { bookingId, paymentId, status } })` |
| `refunded` ou `charged_back` em outro status ativo (`CHECKED_IN`, `COMPLETED`, `PENDING`) | Só Sentry e auditoria, sem mudar a reserva                                                                                                                                                                                                                                                         |
| `in_mediation` com o `paymentId` da reserva                                               | Só Sentry (`level: 'warning'`) e auditoria `booking.payment-disputed`; reserva intacta                                                                                                                                                                                                             |

Sem dados pessoais no Sentry (nada de nome, e-mail ou CPF).

- [ ] **Step 1: Testes que falham:**
  - `refunded` em `CONFIRMED` → reserva `CANCELLED`, vaga liberada, `refundPayment` não chamado, auditoria e notificação feitas, Sentry com `level: 'warning'`;
  - `charged_back` em `CONFIRMED` → igual, com `level: 'error'`;
  - `refunded` em `CANCELLED` → nada (sem `updateMany`, sem Sentry);
  - `refunded` de `paymentId` antigo → nada;
  - `in_mediation` em `CONFIRMED` → reserva intacta, Sentry `warning`, auditoria `booking.payment-disputed`;
  - corrida (`updateMany` devolve `count: 0`) → 200 e evento marcado como processado;
  - `self-service.test.ts`: cancelamento pelo turista continua chamando `refundPayment`.
- [ ] **Step 2:** Rodar e ver as falhas.
- [ ] **Step 3:** Implementar `opts.refund` e `handleReversedPayment`; no passo 7, `refunded`/`charged_back`/`in_mediation` chamam a função nova.
- [ ] **Step 4:** Rodar `webhooks.flow.test.ts`, `webhooks.notify.test.ts`, `self-service.test.ts`: PASS.

---

### Task 5: Sentry do site sem dados pessoais

O servidor (API) já limpa corpo, query e cookies. O site manda URLs com query (`?token=`, `?email=`) em eventos e breadcrumbs.

**Files:**

- Create: `apps/web/src/lib/sentry-scrub.ts`
- Test: `apps/web/src/lib/sentry-scrub.test.ts`
- Modify: `apps/web/sentry.client.config.ts`, `apps/web/sentry.server.config.ts` (`beforeSend: scrubEvent`, `beforeSendTransaction: scrubEvent`, `beforeBreadcrumb: scrubBreadcrumb`)

**Interfaces:**

- Produces: `scrubEvent<T extends Event>(event: T): T` e `scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb`, tipos de `@sentry/nextjs`. Mesma regra de `apps/api/src/shared/sentry.ts` (`scrubRequest`): apaga `request.data`, `request.query_string`, `request.cookies`; `request.url` fica só com o caminho; nos dados de span e de `contexts.trace.data`, apaga `http.query` e `url.query` e deixa só o caminho em `http.target`, `http.url`, `url`, `url.full`. No breadcrumb, deixa só o caminho em `data.url`, `data.from`, `data.to`.

- [ ] **Step 1: Testes que falham:**
  - evento com `request: { url: 'https://capiturismo.com.br/cancelar?token=abc', data: {cpf: '1'}, query_string: 'token=abc', cookies: {a: '1'} }` → `url` vira `https://capiturismo.com.br/cancelar`; `data`, `query_string` e `cookies` ausentes;
  - transação com `spans: [{ data: { 'url.full': 'https://x/api?email=a@b.c', 'url.query': 'email=a@b.c' } }]` → `url.full` sem query, `url.query` ausente;
  - breadcrumb de navegação `{ category: 'navigation', data: { from: '/a?token=1', to: '/b?email=x' } }` → `from: '/a'`, `to: '/b'`;
  - breadcrumb `fetch` com `data.url` relativo com query → só o caminho;
  - evento sem `request` → devolvido sem erro.
- [ ] **Step 2:** Rodar e ver a falha.
- [ ] **Step 3:** Implementar e ligar nos dois `Sentry.init`.
- [ ] **Step 4:** Rodar: PASS. `pnpm typecheck` e `pnpm lint` no site.

---

### Task 6: Job de limpeza de tokens avisa o Sentry

**Files:**

- Modify: `apps/api/src/modules/auth/token.service.ts:110-112`
- Test: `apps/api/src/modules/auth/token-cleanup.job.test.ts` (novo; mesmo padrão de mocks de `src/modules/bookings/expiry.job.test.ts`)

- [ ] **Step 1: Teste que falha:** `prisma.refreshToken.deleteMany` rejeita → `onTick()` resolve sem erro, `Sentry.captureException(err, { tags: { job: 'token-cleanup' } })` chamado, `app.log.error` chamado com `{ err }` e a mensagem atual. Um segundo teste: sucesso → Sentry não chamado.
- [ ] **Step 2:** Rodar e ver a falha.
- [ ] **Step 3:** Adicionar a captura no `catch` (import de `../../shared/sentry`).
- [ ] **Step 4:** Rodar: PASS.

---

## Fechamento

- [ ] Suíte inteira da API (`cd apps/api && pnpm vitest run`) e do site (`cd apps/web && pnpm vitest run`): verde, salvo o teste instável já conhecido de `painel/disponibilidade`.
- [ ] `pnpm typecheck` e `pnpm lint` na API e no site.
- [ ] Revisão final.

## Ações do dono depois do deploy

1. Na Railway, conferir `BOOKING_EXPIRY_MINUTES` do serviço da API (pode ficar como está; o código usa no mínimo 31).
2. A migração `20261205000000_booking_confirmed_at` roda no deploy (`prisma migrate deploy`); conferir no log.
3. No roteiro do Mercado Pago (Parte A), passo A5: o PIX deve sair com 31 minutos.
