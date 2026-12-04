# Grupo 2 — Cancelar sem travar nem deixar reserva órfã: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Toda reserva pode ser cancelada depois de confirmada à mão, bloquear um dia nunca passa por cima de um passeio reservado, e arquivar roteiro ou cancelar horário nunca deixa reserva ativa em horário cancelado, mesmo quando um estorno falha no meio.

**Architecture:** Cinco correções isoladas no lugar onde o defeito está (itens G2-01 a G2-05 do spec), cada uma com o teste que reproduz o defeito antes do fix. A única peça nova é um arquivo de teste de integração contra Postgres real, com script próprio, usado só por G2-03 e G2-04 (seção 5 do spec). Nenhuma camada nova: o cancelamento continua passando por `cancel-booking.ts`.

**Tech Stack:** Fastify 5, Prisma 7 (`@prisma/adapter-pg`), Vitest (unitário com Prisma mockado; integração com Postgres 16 do `docker-compose.yml`), SDK `mercadopago`.

**Spec:** `docs/superpowers/specs/2026-12-01-prontidao-producao-design.md` (seção 7, Grupo 2; seção 5 para o teste de integração)

## Global Constraints

- Um item do spec por task; não "melhorar" código vizinho.
- Teste que reproduz o defeito primeiro, visto falhar, depois o fix.
- **Não commitar.** Ao fim do grupo, parar: o dono testa e commita. As mensagens sugeridas estão no fim de cada task.
- Mensagens de erro em português. Nome na UI e nos e-mails é "CAPI".
- IDs são CUID, não UUID.
- Nenhuma chamada real ao Mercado Pago em teste: `mercadopago`, `fetch` e `services/payment.service` sempre mockados, inclusive no teste de integração.
- Zod em toda rota; `prisma.$transaction` em operação de reserva.
- Este grupo não toca o web: nenhuma tela muda.
- Caminhos relativos a `apps/api/`. Comandos: `corepack pnpm -C apps/api exec vitest run <arquivo>` (o `pnpm` não está no PATH desta máquina).
- O teste de integração **só roda contra banco local cujo nome termina em `_test`**. O `.env` da API aponta para outro banco; o teste nunca usa `DATABASE_URL` do `.env`.

## Review Focus

Condições que o spec implica e que nenhum teste pedido por ele cobre. Cada uma tem o teste na task dona do código.

1. **Confirmar à mão uma reserva sem `paymentId`** (a criação do PIX falhou): confirma sem chamar o Mercado Pago. Teste na Task 1.
2. **O webhook `cancelled` chega entre o cancelamento do PIX e a confirmação** e expira a reserva: a confirmação responde 409, não notifica e não grava auditoria. Teste na Task 1. A janela existe porque o spec manda cancelar o PIX antes de confirmar; fica registrada como risco conhecido no fim deste plano.
3. **A consulta ao pagamento também falha** (Mercado Pago fora do ar): a confirmação responde 502 e a reserva continua PENDING. Teste na Task 1.
4. **Reserva paga durante o cancelamento em massa** (o webhook confirma uma reserva pendente depois de ela ter sido lida): o `cancelBooking` responde 409 e hoje a reserva é pulada e fica confirmada em horário cancelado. A ação tem de terminar com erro e ser repetível. Teste na Task 4.
5. **Reserva cujo estorno falhou no cancelamento em massa:** o turista não recebe e-mail nem notificação de cancelamento. Teste na Task 4.

---

### Task 1: Confirmação manual cancela o PIX pendente (G2-01)

**Files:**

- Modify: `src/services/payment.service.ts` (nova função, ao lado de `cancelPixPayment`)
- Modify: `src/modules/bookings/routes/admin.route.ts:202-221` (handler de `PATCH /tenants/:slug/bookings/:id/confirm`)
- Test: `src/services/payment.status.test.ts` (criar)
- Test: `src/__tests__/bookings-confirm.test.ts`
- Test: `src/modules/bookings/cancel-booking.test.ts`

**Interfaces:**

- Produces: `getPaymentStatus(paymentId: string): Promise<string | null>` em `payment.service.ts`. Devolve o `status` do pagamento no MP (`'approved'`, `'pending'`, `'cancelled'`...), `null` quando não há `MP_ACCESS_TOKEN`. Propaga o erro do SDK.
- Consumes: `cancelPixPayment(paymentId)` (já existe; lança em resposta não-ok; sem token retorna sem fazer nada) e `auditLog(prisma, entry)` de `shared/audit`.

Regra do handler, depois da checagem `booking.status !== 'PENDING'` que já existe:

| Situação                                                                 | Ação                                                                                               |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `paymentId` nulo                                                         | confirma direto                                                                                    |
| `cancelPixPayment` resolve                                               | confirma com `paymentId: null`                                                                     |
| `cancelPixPayment` lança e `getPaymentStatus` devolve `'approved'`       | confirma mantendo o `paymentId`                                                                    |
| `cancelPixPayment` lança e o status é outro, ou `getPaymentStatus` lança | 502 `'Não foi possível cancelar a cobrança PIX desta reserva. Tente novamente.'`, reserva intocada |
| `updateMany` devolve `count: 0` depois de o PIX ter sido cancelado       | 409 `'A reserva foi alterada por outra operação. Atualize e tente novamente.'`                     |

Quando `count: 0` e nenhum PIX foi cancelado, o 400 atual (`'Apenas reservas pendentes podem ser confirmadas'`) continua valendo.

Auditoria, só quando confirma: `{ actorType: 'USER', action: 'booking.confirmed_manually', targetType: 'BOOKING', targetId: id, ipAddress: clientIp(request), metadata: { tenantSlug: slug, actorId: user.sub, previousPaymentId: <paymentId cancelado ou null>, paymentKept: <true quando confirmou mantendo o paymentId> } }`.

- [ ] **Step 1: Testes que falham — `getPaymentStatus`.** Criar `src/services/payment.status.test.ts` mockando `mercadopago` do mesmo jeito que `src/services/payment.create.test.ts` (`Payment.get` como `vi.fn()`):

```ts
it('devolve o status do pagamento no MP', async () => {
  process.env.MP_ACCESS_TOKEN = 'test'
  get.mockResolvedValue({ id: 123, status: 'approved' })
  await expect(getPaymentStatus('123')).resolves.toBe('approved')
  expect(get).toHaveBeenCalledWith({ id: '123' })
})

it('sem MP_ACCESS_TOKEN devolve null sem chamar o MP', async () => {
  delete process.env.MP_ACCESS_TOKEN
  await expect(getPaymentStatus('123')).resolves.toBeNull()
  expect(get).not.toHaveBeenCalled()
})

it('propaga a falha do MP', async () => {
  process.env.MP_ACCESS_TOKEN = 'test'
  get.mockRejectedValue(new Error('timeout'))
  await expect(getPaymentStatus('123')).rejects.toThrow('timeout')
})
```

- [ ] **Step 2: Testes que falham — confirmação.** Em `src/__tests__/bookings-confirm.test.ts`: o mock de `../services/payment.service` ganha `cancelPixPayment: vi.fn()` e `getPaymentStatus: vi.fn()`; o mock de `../database` ganha `auditLog: { create: vi.fn().mockResolvedValue({}) }`. Fixture `pending(over = {})` devolvendo `{ id: 'b1', tenantId: TENANT.id, status: 'PENDING', paymentId: 'mp-1', slot: null, ...over }`. Novo `describe('confirmação manual e o PIX pendente')`:

```ts
it('cancela o PIX, limpa o paymentId e grava auditoria', async () => {
  db.booking.findFirst.mockResolvedValue(pending())
  ;(cancelPixPayment as Mock).mockResolvedValue(undefined)
  db.booking.updateMany.mockResolvedValue({ count: 1 })
  db.booking.findUniqueOrThrow.mockResolvedValue({ id: 'b1', status: 'CONFIRMED' })

  const res = await confirm()

  expect(res.statusCode).toBe(200)
  expect(cancelPixPayment).toHaveBeenCalledWith('mp-1')
  expect(db.booking.updateMany).toHaveBeenCalledWith({
    where: { id: 'b1', status: 'PENDING' },
    data: { status: 'CONFIRMED', paymentId: null },
  })
  expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({
    action: 'booking.confirmed_manually',
    targetId: 'b1',
    metadata: { actorId: 'admin-1', previousPaymentId: 'mp-1', paymentKept: false },
  })
})

it('PIX não cancelou e o pagamento está aprovado → confirma mantendo o paymentId', async () => {
  db.booking.findFirst.mockResolvedValue(pending())
  ;(cancelPixPayment as Mock).mockRejectedValue(new Error('HTTP 400'))
  ;(getPaymentStatus as Mock).mockResolvedValue('approved')
  db.booking.updateMany.mockResolvedValue({ count: 1 })
  db.booking.findUniqueOrThrow.mockResolvedValue({ id: 'b1', status: 'CONFIRMED' })

  const res = await confirm()

  expect(res.statusCode).toBe(200)
  expect(db.booking.updateMany).toHaveBeenCalledWith({
    where: { id: 'b1', status: 'PENDING' },
    data: { status: 'CONFIRMED' },
  })
  expect(db.auditLog.create.mock.calls[0][0].data.metadata).toMatchObject({
    previousPaymentId: null,
    paymentKept: true,
  })
})

it.each([['pending'], ['in_process'], [null]])(
  'PIX não cancelou e o pagamento está %s → 502 e reserva continua PENDING',
  async (status) => {
    db.booking.findFirst.mockResolvedValue(pending())
    ;(cancelPixPayment as Mock).mockRejectedValue(new Error('HTTP 500'))
    ;(getPaymentStatus as Mock).mockResolvedValue(status)

    const res = await confirm()

    expect(res.statusCode).toBe(502)
    expect(res.json().message).toBe(
      'Não foi possível cancelar a cobrança PIX desta reserva. Tente novamente.',
    )
    expect(db.booking.updateMany).not.toHaveBeenCalled()
    expect(notifyBookingEvent).not.toHaveBeenCalled()
  },
)

it('a consulta ao pagamento também falha → 502 e reserva continua PENDING', async () => {
  db.booking.findFirst.mockResolvedValue(pending())
  ;(cancelPixPayment as Mock).mockRejectedValue(new Error('HTTP 500'))
  ;(getPaymentStatus as Mock).mockRejectedValue(new Error('timeout'))

  const res = await confirm()

  expect(res.statusCode).toBe(502)
  expect(db.booking.updateMany).not.toHaveBeenCalled()
})

it('reserva sem paymentId → confirma sem chamar o MP', async () => {
  db.booking.findFirst.mockResolvedValue(pending({ paymentId: null }))
  db.booking.updateMany.mockResolvedValue({ count: 1 })
  db.booking.findUniqueOrThrow.mockResolvedValue({ id: 'b1', status: 'CONFIRMED' })

  const res = await confirm()

  expect(res.statusCode).toBe(200)
  expect(cancelPixPayment).not.toHaveBeenCalled()
  expect(db.booking.updateMany).toHaveBeenCalledWith({
    where: { id: 'b1', status: 'PENDING' },
    data: { status: 'CONFIRMED' },
  })
})

it('reserva mudou depois de o PIX ser cancelado → 409, sem notificação e sem auditoria', async () => {
  db.booking.findFirst.mockResolvedValue(pending())
  ;(cancelPixPayment as Mock).mockResolvedValue(undefined)
  db.booking.updateMany.mockResolvedValue({ count: 0 })

  const res = await confirm()

  expect(res.statusCode).toBe(409)
  expect(notifyBookingEvent).not.toHaveBeenCalled()
  expect(db.auditLog.create).not.toHaveBeenCalled()
})
```

Os três testes que já existem no arquivo passam a usar `pending()` onde hoje montam a reserva à mão; o primeiro deles (`'PENDING → confirma com updateMany guardado e notifica'`) usa `pending({ paymentId: null })` para manter a asserção atual do `updateMany`.

- [ ] **Step 3: Trava do cancelamento.** Em `src/modules/bookings/cancel-booking.test.ts`, novo teste: reserva `{ status: 'CONFIRMED', paymentId: null }` → `refundPayment` não é chamado, o `updateMany` para `CANCELLED` roda e a vaga é liberada (mesmas asserções de vaga do teste `'CONFIRMED: estorna antes de cancelar e libera a vaga'`). **Este teste já passa hoje** (`cancel-booking.ts:30` só estorna com `paymentId`); ele fica como trava do comportamento que o spec exige, não como reprodução de defeito.

- [ ] **Step 4: Rodar e ver falhar.** `corepack pnpm -C apps/api exec vitest run src/services/payment.status.test.ts src/__tests__/bookings-confirm.test.ts src/modules/bookings/cancel-booking.test.ts` → falham os testes de `getPaymentStatus` (função não existe) e os novos de confirmação; o do Step 3 passa.

- [ ] **Step 5: Fix.** Implementar `getPaymentStatus` em `payment.service.ts` com `new Payment(client).get({ id: paymentId })`, montando o `client` como `attemptCreatePayment` já faz. No handler de confirmação, aplicar a tabela acima entre a checagem de status e o `updateMany`, e gravar a auditoria depois do `updateMany` com `count: 1`. Não mexer em `cancel-booking.ts` nem no webhook.

- [ ] **Step 6: Rodar e ver passar.** Mesmo comando do Step 4 → PASS. Depois `corepack pnpm -C apps/api run typecheck` → sem erros.

- [ ] **Step 7: Parar.** Commit sugerido: `fix(api): confirmação manual cancela o PIX pendente antes de confirmar`. Conferência no sandbox (o MP recusa estorno de pagamento não aprovado; o MP aceita cancelar PIX pendente) fica no item G6-02.

---

### Task 2: Bloquear um dia enxerga horários reservados (G2-02)

**Files:**

- Modify: `src/modules/packages/routes/slots.route.ts:446-479` (handler de `PATCH /tenants/:slug/packages/:id/slots/block`)
- Test: `src/modules/packages/packages.edit.routes.test.ts`

Não existe hoje nenhum teste desta rota. O arquivo de teste já mocka `departureSlot.findMany` e `departureSlot.updateMany`; se `updateMany` faltar no mock, acrescentar.

Decisões:

- A busca passa a usar `status: { in: ['OPEN', 'FULL'] }`.
- Data com qualquer horário de `booked > 0` entra em `datesWithBookings`; a resposta 409 mantém o formato atual (`code: 'SLOTS_HAVE_BOOKINGS'`, mesma mensagem, `datesWithBookings`).
- Havendo qualquer data com reserva, nada é bloqueado (tudo ou nada, como hoje).
- O `updateMany` passa a `where: { id: { in: slotIds }, status: 'OPEN', booked: 0 }`, com `slotIds` só dos horários `OPEN`. Horário `FULL` com `booked: 0` (dado legado) não é bloqueado nem recusado.

- [ ] **Step 1: Testes que falham.** Novo `describe('PATCH /slots/block')`, com o roteiro `pkg` e o helper `auth('ADMIN')` que o arquivo já usa, e o corpo `{ dates: ['2027-01-04'] }`:

```ts
const slot = (over = {}) => ({
  id: 's1',
  status: 'OPEN',
  booked: 0,
  startsAt: new Date('2027-01-04T11:00:00Z'),
  ...over,
})

it('dia com horário reservado (FULL) → 409 com a data e nada é bloqueado', async () => {
  db.departureSlot.findMany.mockResolvedValue([slot({ status: 'FULL', booked: 4 })])
  const res = await block(['2027-01-04'])
  expect(res.statusCode).toBe(409)
  expect(res.json()).toMatchObject({
    code: 'SLOTS_HAVE_BOOKINGS',
    datesWithBookings: ['2027-01-04'],
  })
  expect(db.departureSlot.updateMany).not.toHaveBeenCalled()
})

it('a busca inclui horários OPEN e FULL', async () => {
  db.departureSlot.findMany.mockResolvedValue([])
  await block(['2027-01-04'])
  expect(db.departureSlot.findMany.mock.calls[0][0].where.status).toEqual({ in: ['OPEN', 'FULL'] })
})

it('data livre junto de data reservada → 409 e nem a livre é bloqueada', async () => {
  db.departureSlot.findMany.mockResolvedValue([
    slot({ id: 's1' }),
    slot({ id: 's2', status: 'FULL', booked: 2, startsAt: new Date('2027-01-05T11:00:00Z') }),
  ])
  const res = await block(['2027-01-04', '2027-01-05'])
  expect(res.statusCode).toBe(409)
  expect(res.json().datesWithBookings).toEqual(['2027-01-05'])
  expect(db.departureSlot.updateMany).not.toHaveBeenCalled()
})

it('dia livre → bloqueia com guarda de status e de ocupação', async () => {
  db.departureSlot.findMany.mockResolvedValue([slot()])
  db.departureSlot.updateMany.mockResolvedValue({ count: 1 })
  const res = await block(['2027-01-04'])
  expect(res.statusCode).toBe(200)
  expect(res.json()).toEqual({ cancelled: 1 })
  expect(db.departureSlot.updateMany).toHaveBeenCalledWith({
    where: { id: { in: ['s1'] }, status: 'OPEN', booked: 0 },
    data: { status: 'CANCELLED' },
  })
})
```

`block(dates)` é um helper local que faz o `app.inject` do `PATCH /tenants/agencia-a/packages/p1/slots/block`.

- [ ] **Step 2: Rodar e ver falhar.** `corepack pnpm -C apps/api exec vitest run src/modules/packages/packages.edit.routes.test.ts -t "slots/block"` → falham o segundo e o quarto (o `where` atual); o primeiro e o terceiro passam com o mock, porque o defeito real é a busca não trazer o horário `FULL`. O segundo teste é o que reproduz o defeito.

- [ ] **Step 3: Fix.** Aplicar as quatro decisões acima no handler.

- [ ] **Step 4: Rodar e ver passar.** `corepack pnpm -C apps/api exec vitest run src/modules/packages/packages.edit.routes.test.ts` → PASS, arquivo inteiro.

- [ ] **Step 5: Parar.** Commit sugerido: `fix(api): bloqueio de dia recusa datas com horário reservado`.

---

### Task 3: Link de cancelamento vale até o início do passeio (G2-05)

**Files:**

- Modify: `src/modules/bookings/booking.service.ts:183`
- Test: `src/__tests__/bookings-create.test.ts`
- Test: `src/__tests__/cancel-self.test.ts`

Decisões:

- Na criação, `cancelTokenExpiresAt` passa a ser `slot.startsAt` (o `slot` já está lido sob lock na mesma transação).
- `routes/cancel.route.ts` não muda: a checagem do token (`:62-64`) e a do início do passeio (`:67`) continuam.
- O texto do e-mail não muda (depende da decisão D2).
- Reservas que já existem ficam com o prazo de 48h: são dados de teste, que serão apagados pelo item M0-03. Sem migration de dados.

- [ ] **Step 1: Teste que falha — criação.** Em `bookings-create.test.ts`, no teste de criação com sucesso que já captura o `data` passado a `tx.booking.create`, com `OPEN_SLOT.startsAt` conhecido:

```ts
expect(createData.cancelTokenExpiresAt).toEqual(OPEN_SLOT.startsAt)
```

Se nenhum teste do arquivo captura esse `data`, criar um: `'token de cancelamento vence no início do passeio'`.

- [ ] **Step 2: Teste de rota.** Em `cancel-self.test.ts`, no `describe` do lookup por token, usando a montagem que o arquivo já tem:

```ts
it('reserva criada há 5 dias, passeio daqui a 3 → cancela pelo token', async () => {
  const startsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
  db.booking.findFirst.mockResolvedValue({
    ...BOOKING,
    status: 'CONFIRMED',
    createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
    cancelTokenExpiresAt: startsAt,
    slot: { startsAt, package: { name: 'Trilha' } },
  })
  const res = await cancelByToken('mock-cancel-token')
  expect(res.statusCode).toBe(200)
  expect(cancelBooking).toHaveBeenCalled()
})
```

`BOOKING`, `cancelByToken` e o mock de `cancelBooking` seguem o que o arquivo já define; criar o que faltar. **Este teste já passa hoje com a data nova**; ele trava o comportamento ponta a ponta. A reprodução do defeito é o Step 1.

- [ ] **Step 3: Rodar e ver falhar.** `corepack pnpm -C apps/api exec vitest run src/__tests__/bookings-create.test.ts src/__tests__/cancel-self.test.ts` → falha a asserção do Step 1 (recebe agora + 48h).

- [ ] **Step 4: Fix.** Trocar a linha 183 por `cancelTokenExpiresAt: slot.startsAt,` e remover o comentário `// 48 hours`.

- [ ] **Step 5: Rodar e ver passar.** Mesmo comando → PASS.

- [ ] **Step 6: Parar.** Commit sugerido: `fix(api): link de cancelamento vale até o início do passeio`.

---

### Task 4: Cancelamento em massa fecha os horários primeiro (G2-03)

**Files:**

- Create: `vitest.integration.config.ts`
- Create: `src/__integration__/cancel-slots.itest.ts`
- Modify: `package.json` (script `test:integration`)
- Modify: `src/modules/bookings/cancel-future-slots.ts`
- Test: `src/modules/bookings/cancel-future-slots.test.ts`

**Interfaces:**

- Produces: `cancelFutureSlots(where, log)` mantém a assinatura e o retorno `{ slotsCancelled, bookingsCancelled }`. Muda o erro: lança `AppError` 502 no fim, depois de tentar todas as reservas, com a mensagem `` `Não foi possível cancelar ${n} reserva(s). As demais foram canceladas; repita a ação para concluir.` ``, onde `n` é o número de reservas ainda ativas nesses horários.
- Produces (para a Task 5): infraestrutura de integração — script `test:integration`, config, e no arquivo `.itest.ts` os helpers `seedPackage()` e `seedSlot()`.

Infraestrutura de integração (decisões):

- Banco: `turismo_test` no Postgres do `docker-compose.yml`. URL em `DATABASE_URL_TEST`, padrão `postgresql://turismo:turismo123@127.0.0.1:5432/turismo_test`.
- `vitest.integration.config.ts`: `include: ['src/**/*.itest.ts']`, `fileParallelism: false`, e `test.env.DATABASE_URL` igual à URL de teste. O config **lança erro** se o host não for `127.0.0.1`/`localhost` ou se o nome do banco não terminar em `_test`.
- O `vitest.config.ts` padrão não inclui `*.itest.ts`, então `pnpm test` não muda.
- Script: `"test:integration": "vitest run --config vitest.integration.config.ts"`.
- Schema do banco de teste: `prisma migrate deploy` com `DATABASE_URL` = URL de teste, rodado num `globalSetup` do config. Se alguma migration antiga falhar em banco vazio (10 das 41 são correção de deriva), usar `prisma db push` no lugar e registrar isso num comentário no `globalSetup`.
- Cada teste limpa as tabelas que semeou (`Booking`, `DepartureSlot`, `TourPackage`, `Tenant`) em `beforeEach`.
- `services/payment.service`, `shared/email` e `notifications/booking-events` são mockados com `vi.mock`, como nos testes unitários. Só o Prisma é real.

Nova ordem de `cancelFutureSlots`:

1. Busca os horários futuros (`startsAt > agora`) que casam com `where` e que estão `OPEN`/`FULL`, **ou** `CANCELLED` com alguma reserva `PENDING`/`CONFIRMED`. Seleciona `id`, `status`, `startsAt`, `package.name`. Nenhum → devolve zeros.
2. Fecha: `updateMany` com `where: { id: { in: <ids OPEN/FULL> }, status: { in: ['OPEN', 'FULL'] } }` → `CANCELLED`. O `count` é o `slotsCancelled`. Pula se não houver nenhum `OPEN`/`FULL`.
3. **Depois de fechar**, lê as reservas `PENDING`/`CONFIRMED` de todos os horários do passo 1 (`booking.findMany`). É essa leitura posterior que pega a reserva criada em corrida.
4. Para cada reserva, `cancelBooking`. Qualquer erro (409 ou falha de estorno) → registra no log e segue para a próxima. Sucesso → conta, notifica e envia o e-mail (como hoje).
5. Relê quantas reservas `PENDING`/`CONFIRMED` restam nesses horários (`booking.count`). Restou alguma → lança o `AppError` 502 acima. Isso cobre o estorno que falhou e a reserva que foi paga no meio (409): nos dois casos a reserva continua ativa e repetir a ação a cancela. Reserva que outra operação já cancelou ou expirou não conta.

- [ ] **Step 1: Infraestrutura.** Criar o config, o script e o `globalSetup`. Criar `src/__integration__/cancel-slots.itest.ts` com os mocks, a limpeza e os helpers `seedPackage(): Promise<{ tenantId: string; packageId: string }>` (roteiro publicado e ativo) e `seedSlot(packageId: string, over?: Partial<{ startsAt: Date; status: string; booked: number }>): Promise<{ id: string }>`, mais um teste de fumaça:

```ts
it('fumaça: semeia e lê um horário no banco de teste', async () => {
  const { packageId } = await seedPackage()
  const slot = await seedSlot(packageId)
  expect(await prisma.departureSlot.count({ where: { id: slot.id } })).toBe(1)
})
```

- [ ] **Step 2: Subir o banco e ver a fumaça passar.**

```bash
docker compose up -d postgres
docker exec turismo_postgres createdb -U turismo turismo_test
corepack pnpm -C apps/api run test:integration
```

Esperado: 1 teste, PASS. Se a porta 5432 já estiver ocupada por outro Postgres, parar e avisar o dono em vez de trocar a porta por conta própria.

- [ ] **Step 3: Testes de integração que falham.** No mesmo arquivo, `describe('cancelFutureSlots (banco real)')`. As reservas são criadas direto com `prisma.booking.create` (helper local `seedBooking(slotId, over)` que também marca o horário como `FULL`, `booked: pax`):

```ts
it('reserva criada durante o cancelamento em massa nunca fica ativa', async () => {
  const { tenantId, packageId } = await seedPackage()
  const s1 = await seedSlot(packageId)
  const s2 = await seedSlot(packageId, { startsAt: daysFromNow(10) })
  await seedBooking(s1.id, { status: 'CONFIRMED', paymentId: 'mp-1' })

  // Enquanto a reserva de s1 é estornada, um turista tenta reservar s2
  let late: unknown
  ;(refundPayment as Mock).mockImplementationOnce(async () => {
    late = await createBooking(bookingInput({ tenantId, slotId: s2.id })).catch((e) => e)
  })

  await cancelFutureSlots({ packageId }, log)

  expect(late).toBeInstanceOf(AppError)
  expect((late as AppError).message).toBe('Slot indisponível')
  expect(
    await prisma.booking.count({
      where: { slot: { packageId }, status: { in: ['PENDING', 'CONFIRMED'] } },
    }),
  ).toBe(0)
})

it('estorno falhando: cancela as demais e devolve erro; repetir conclui', async () => {
  const { packageId } = await seedPackage()
  const s1 = await seedSlot(packageId)
  const s2 = await seedSlot(packageId, { startsAt: daysFromNow(10) })
  const b1 = await seedBooking(s1.id, { status: 'CONFIRMED', paymentId: 'mp-1' })
  const b2 = await seedBooking(s2.id, { status: 'CONFIRMED', paymentId: 'mp-2' })
  ;(refundPayment as Mock).mockRejectedValueOnce(new Error('HTTP 500'))

  await expect(cancelFutureSlots({ packageId }, log)).rejects.toMatchObject({ statusCode: 502 })

  const after = await prisma.booking.findMany({ where: { id: { in: [b1.id, b2.id] } } })
  expect(after.filter((b) => b.status === 'CANCELLED')).toHaveLength(1)
  expect(await prisma.departureSlot.count({ where: { packageId, status: 'CANCELLED' } })).toBe(2)

  ;(refundPayment as Mock).mockResolvedValue(undefined)
  await expect(cancelFutureSlots({ packageId }, log)).resolves.toMatchObject({
    bookingsCancelled: 1,
  })
  expect(
    await prisma.booking.count({ where: { id: { in: [b1.id, b2.id] }, status: 'CANCELLED' } }),
  ).toBe(2)
})
```

`bookingInput()` monta um `CreateBookingInput` válido (ver `booking.service.ts:58-71`); `createPixPayment` mockado devolve um PIX fictício.

- [ ] **Step 4: Testes unitários que falham.** Reescrever `cancel-future-slots.test.ts` para a nova ordem. O mock de `../../database` ganha `booking: { findMany: vi.fn(), count: vi.fn() }`; `departureSlot.findMany` passa a devolver horários sem `bookings`, `booking.findMany` devolve as reservas com `slotId` e `booking.count` (a releitura final) devolve `0` por padrão. Testes:

```ts
it('fecha os horários antes de cancelar qualquer reserva', async () => {
  await cancelFutureSlots({ packageId: 'p1' }, log)
  expect(db.departureSlot.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
    (cancelBooking as any).mock.invocationCallOrder[0],
  )
  expect(db.departureSlot.updateMany).toHaveBeenCalledWith({
    where: { id: { in: ['s1'] }, status: { in: ['OPEN', 'FULL'] } },
    data: { status: 'CANCELLED' },
  })
})

it('inclui horário futuro já CANCELLED que ainda tem reserva ativa', async () => {
  await cancelFutureSlots({ packageId: 'p1' }, log)
  expect(db.departureSlot.findMany.mock.calls[0][0].where.OR).toEqual([
    { status: { in: ['OPEN', 'FULL'] } },
    { status: 'CANCELLED', bookings: { some: { status: { in: ['PENDING', 'CONFIRMED'] } } } },
  ])
})

it('estorno falhou → tenta as demais e só no fim devolve 502 com a contagem', async () => {
  ;(cancelBooking as any).mockRejectedValueOnce(new AppError('estorno', 502))
  db.booking.count.mockResolvedValue(1)
  await expect(cancelFutureSlots({ packageId: 'p1' }, log)).rejects.toMatchObject({
    statusCode: 502,
    message:
      'Não foi possível cancelar 1 reserva(s). As demais foram canceladas; repita a ação para concluir.',
  })
  expect(cancelBooking).toHaveBeenCalledTimes(2)
  expect(db.booking.count).toHaveBeenCalledWith({
    where: { slotId: { in: ['s1'] }, status: { in: ['PENDING', 'CONFIRMED'] } },
  })
})

it('reserva paga no meio (409) e ainda ativa → 502, repetir conclui', async () => {
  ;(cancelBooking as any).mockRejectedValueOnce(new AppError('mudou', 409))
  db.booking.count.mockResolvedValue(1)
  await expect(cancelFutureSlots({ packageId: 'p1' }, log)).rejects.toMatchObject({
    statusCode: 502,
  })
})

it('reserva que outra operação já cancelou (409) não segura a ação', async () => {
  ;(cancelBooking as any).mockRejectedValueOnce(new AppError('mudou', 409))
  db.booking.count.mockResolvedValue(0)
  await expect(cancelFutureSlots({ packageId: 'p1' }, log)).resolves.toEqual({
    slotsCancelled: 1,
    bookingsCancelled: 1,
  })
})

it('reserva cujo estorno falhou não recebe e-mail nem notificação', async () => {
  ;(cancelBooking as any).mockRejectedValueOnce(new AppError('estorno', 502))
  await cancelFutureSlots({ packageId: 'p1' }, log).catch(() => {})
  expect(send).toHaveBeenCalledTimes(1)
  expect(notifyBookingEvent).toHaveBeenCalledTimes(1)
})
```

Manter, adaptado à nova forma dos mocks, o teste `'sem datas futuras não faz nada'`. Remover `'estorno falhou → interrompe sem cancelar as datas'` e `'reserva que mudou no meio (409 do cancelBooking) é ignorada e o resto segue'`: o primeiro descreve um comportamento que deixa de existir e o segundo é substituído pelos dois testes de 409 acima.

- [ ] **Step 5: Rodar e ver falhar.** `corepack pnpm -C apps/api exec vitest run src/modules/bookings/cancel-future-slots.test.ts` e `corepack pnpm -C apps/api run test:integration` → os testes novos falham; no de corrida, `late` é uma reserva criada, não um erro.

- [ ] **Step 6: Fix.** Reescrever o corpo de `cancelFutureSlots` na ordem dos cinco passos acima. Atualizar o comentário do topo da função para a nova ordem. O e-mail usa `startsAt` e `package.name` do horário, localizado por `slotId`.

- [ ] **Step 7: Rodar e ver passar.** Os dois comandos do Step 5 → PASS. Depois `corepack pnpm -C apps/api exec vitest run src/modules/packages src/modules/memberships src/modules/package-requests` → PASS (são os quatro chamadores: `crud.route.ts:332,414`, `package-membership.routes.ts:243`, `package-requests.service.ts:198`; eles mockam `cancelFutureSlots` e não devem mudar).

- [ ] **Step 8: Parar.** Commit sugerido: `fix(api): cancelamento em massa fecha os horários antes de cancelar as reservas`.

---

### Task 5: Cancelar horário pode ser repetido depois de estorno que falhou (G2-04)

**Files:**

- Modify: `src/modules/packages/routes/slots.route.ts:648-663` (transação do `DELETE /tenants/:slug/packages/:id/slots/:slotId`)
- Test: `src/modules/packages/packages.edit.routes.test.ts`
- Test: `src/__integration__/cancel-slots.itest.ts`

**Interfaces:**

- Consumes: `seedPackage()`, `seedSlot()`, `seedBooking()` e o script `test:integration` da Task 4.

Decisão: dentro da transação, quando `slot.status === 'CANCELLED'`:

- sem reserva `PENDING`/`CONFIRMED` no horário → `400 'Slot já cancelado'`, como hoje;
- com reserva ativa → pula a checagem de confirmadas e o `update` do horário, e segue para o laço de cancelamento que já existe depois da transação.

Para horário não cancelado, nada muda (inclusive o 409 `'Esta data tem reservas confirmadas. Cancele-as antes de fechar.'`). O laço continua interrompendo no primeiro estorno que falha: repetir conclui.

- [ ] **Step 1: Testes unitários que falham.** Em `packages.edit.routes.test.ts`, junto dos testes de `DELETE .../slots/s1`. A contagem de reservas ativas usa `tx.booking.count` com `where: { slotId: 's1', status: { in: ['PENDING', 'CONFIRMED'] } }`:

```ts
it('horário já cancelado com reserva ativa → conclui o cancelamento', async () => {
  db.departureSlot.findFirst.mockResolvedValue({ ...slot, status: 'CANCELLED' })
  db.booking.count.mockResolvedValue(1)
  db.booking.findMany.mockResolvedValue([
    { id: 'b1', status: 'CONFIRMED', slotId: 's1', pax: 2, paymentId: 'mp-1' },
  ])
  const res = await app.inject({
    method: 'DELETE',
    url: '/tenants/agencia-a/packages/p1/slots/s1',
    headers: auth('ADMIN'),
  })
  expect(res.statusCode).toBe(200)
  expect(res.json()).toEqual({ message: 'Slot cancelado', bookingsCancelled: 1 })
  expect(cancelBooking).toHaveBeenCalledTimes(1)
  expect(db.departureSlot.update).not.toHaveBeenCalled()
})

it('horário já cancelado sem reserva ativa → 400 Slot já cancelado', async () => {
  db.departureSlot.findFirst.mockResolvedValue({ ...slot, status: 'CANCELLED' })
  db.booking.count.mockResolvedValue(0)
  const res = await app.inject({
    method: 'DELETE',
    url: '/tenants/agencia-a/packages/p1/slots/s1',
    headers: auth('ADMIN'),
  })
  expect(res.statusCode).toBe(400)
  expect(res.json().message).toBe('Slot já cancelado')
})
```

`slot` é a fixture de horário que os testes vizinhos já usam.

- [ ] **Step 2: Teste de integração que falha.** Em `cancel-slots.itest.ts`, `describe('DELETE slot (banco real)')`, com o app montado por `buildApp` de `src/__tests__/helpers/build-app` e um token ADMIN do tenant semeado. O teste parte do estado que a rota deixa hoje quando um estorno falha: horário `CANCELLED` com uma reserva `CONFIRMED` ainda ativa. Esse estado é semeado direto, porque a checagem de confirmadas da própria rota impede chegar a ele sem uma corrida com o webhook:

```ts
it('horário cancelado com reserva paga ativa: estorno falha, repetir conclui', async () => {
  const { packageId } = await seedPackage()
  const s1 = await seedSlot(packageId, { status: 'CANCELLED', booked: 2 })
  const paid = await seedBooking(s1.id, { status: 'CONFIRMED', paymentId: 'mp-1', pax: 2 })
  ;(refundPayment as Mock).mockRejectedValueOnce(new Error('HTTP 500'))

  const first = await del(packageId, s1.id)
  expect(first.statusCode).toBe(502)
  expect(await prisma.booking.count({ where: { id: paid.id, status: 'CONFIRMED' } })).toBe(1)

  const second = await del(packageId, s1.id)
  expect(second.statusCode).toBe(200)
  expect(second.json()).toEqual({ message: 'Slot cancelado', bookingsCancelled: 1 })
  expect(await prisma.booking.count({ where: { id: paid.id, status: 'CANCELLED' } })).toBe(1)
  const slot = await prisma.departureSlot.findUniqueOrThrow({ where: { id: s1.id } })
  expect(slot).toMatchObject({ status: 'CANCELLED', booked: 0 })
})
```

`del(packageId, slotId)` faz o `app.inject` do `DELETE`. Aqui `seedBooking` não altera o status do horário (o `over` de `seedSlot` já o definiu).

- [ ] **Step 3: Rodar e ver falhar.** `corepack pnpm -C apps/api exec vitest run src/modules/packages/packages.edit.routes.test.ts` → o primeiro teste novo falha com 400. `corepack pnpm -C apps/api run test:integration` → a primeira chamada devolve 400 `'Slot já cancelado'` em vez de 502.

- [ ] **Step 4: Fix.** Aplicar a decisão acima dentro da transação.

- [ ] **Step 5: Rodar e ver passar.** Os dois comandos do Step 3 → PASS.

- [ ] **Step 6: Parar.** Commit sugerido: `fix(api): cancelar horário pode ser repetido depois de estorno que falhou`.

---

### Fecho do grupo

- [ ] `corepack pnpm -C apps/api run typecheck` → sem erros
- [ ] `corepack pnpm -C apps/api run lint` → 0 erros (hoje: 21 avisos; não aumentar)
- [ ] `corepack pnpm -C apps/api test` → todos passam (hoje: 997)
- [ ] `corepack pnpm -C apps/api run test:integration` → todos passam
- [ ] `corepack pnpm -C apps/web run typecheck` e `corepack pnpm -C apps/web test` → sem mudança (hoje: 286 testes), já que o grupo não toca o web
- [ ] Parar e entregar ao dono: resumo do que mudou por task, os commits sugeridos e como rodar o teste de integração. Conferência no sandbox do Mercado Pago (cancelar PIX pendente, estorno de pagamento não aprovado) fica no item G6-02.

## Riscos conhecidos, para o dono decidir

**Janela na confirmação manual (Task 1).** O spec manda cancelar o PIX no Mercado Pago antes de confirmar a reserva. Entre as duas coisas, o Mercado Pago pode entregar o webhook `cancelled`, e o webhook expira a reserva e libera o horário (`webhooks.routes.ts:283-320`). Nesse caso a confirmação responde 409 e a equipe precisa criar a reserva de novo. A janela é de milissegundos e o resultado é visível, não silencioso. Fechar a janela exige mexer no webhook ou inverter a ordem (confirmar primeiro, cancelar o PIX depois e desfazer se falhar), o que o spec não pede. Este plano segue o spec e trava o comportamento com teste.

**Horários cancelados sem a ação concluída (Task 4).** Com a nova ordem, se um estorno falha ao arquivar um roteiro, os horários futuros já ficam cancelados e o roteiro continua ativo até a ação ser repetida. É o que o spec descreve; fica registrado porque muda o que a equipe vê no painel nesse intervalo.

**Cancelar um horário avulso ainda pode pular reserva paga no meio (Task 5).** A rota de cancelar horário continua tratando o 409 do `cancelBooking` como "já mudou" e respondendo 200. Se a reserva pendente foi paga nesse instante, ela fica confirmada em horário cancelado; depois da Task 5, repetir o cancelamento do horário a estorna, mas a primeira resposta não avisa. O spec (G2-04) pede só que a rota seja repetível. Corrigir a resposta é uma mudança pequena no mesmo laço; fica fora deste plano até o dono pedir.
