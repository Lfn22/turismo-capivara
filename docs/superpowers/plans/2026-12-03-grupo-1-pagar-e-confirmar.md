# Grupo 1 — Pagar e ver a confirmação: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O turista que paga o PIX vê a confirmação na tela, o PIX vale o prazo cheio, e o webhook só confirma o pagamento certo, no valor certo.

**Architecture:** Quatro correções isoladas no lugar onde o defeito está (itens G1-01 a G1-04 do spec), cada uma com o teste que reproduz o defeito antes do fix. Nenhuma camada nova: muda o limite e a tela do checkout, o cálculo do vencimento do PIX, a conferência no webhook e o envio da chave de idempotência.

**Tech Stack:** Fastify 5, Prisma 7, Vitest (API, Prisma mockado); Next.js 16, React 19, Vitest + Testing Library (web); SDK `mercadopago`.

**Spec:** `docs/superpowers/specs/2026-12-01-prontidao-producao-design.md` (seção 7, Grupo 1)

## Global Constraints

- Um item do spec por task; não "melhorar" código vizinho.
- Teste que reproduz o defeito primeiro, visto falhar, depois o fix.
- **Não commitar.** Ao fim do grupo, parar: o dono testa e commita. As mensagens sugeridas estão no fim de cada task.
- Mensagens de erro e textos de tela em português. Nome na UI é "CAPI".
- Mobile-first em tela tocada (`100dvh`, `clamp()`, iOS Safari); não trocar fontes, ícones, layout nem criar seções: usar só os componentes de `@/src/components/ui/capi` que a tela já importa.
- IDs são CUID, não UUID (a chave de idempotência não é ID de entidade e pode ser UUID).
- Nenhuma chamada real ao Mercado Pago em teste: `mercadopago` e `fetch` sempre mockados.
- Zod em toda rota; `prisma.$transaction` em operação de reserva.
- Comandos de teste: `pnpm -C apps/api exec vitest run <arquivo>` e `pnpm -C apps/web exec vitest run <arquivo>`.

## Review Focus

1. **Webhook `approved` chega antes de `booking.paymentId` ser gravado** (a criação grava o `paymentId` depois de criar o PIX): deve confirmar, não estornar. Teste na Task 4.
2. **Reserva legada sem `amount`** recebe `approved`: deve confirmar (não há valor para comparar), não estornar. Teste na Task 4.
3. **Valor com centavos** (`1000.10` no banco, `1000.1` do MP): comparação em centavos inteiros, sem falso "divergente". Teste na Task 4.
4. **Retentativa de `createPixPayment`** depois de falha: as três tentativas enviam o mesmo `date_of_expiration`, senão a chave de idempotência do MP recebe corpos diferentes. Teste na Task 3.
5. **Reenvio do formulário depois de erro HTTP** (por exemplo 502 do pagamento, em que a API já liberou a reserva): a chave de idempotência tem de ser nova, senão a API devolve a reserva morta. Teste na Task 5.

---

### Task 1: Limite da rota pública de reserva comporta o polling (G1-01, API)

**Files:**

- Modify: `apps/api/src/modules/bookings/routes/admin.route.ts:27-37`
- Test: `apps/api/src/__tests__/booking-public-get.test.ts`

**Interfaces:**

- Produces: `GET /tenants/:slug/bookings/:id?email=` aceita 240 requisições por 15 minutos por par IP + id da reserva.

Contexto: o checkout consulta a cada 5 s (180 chamadas em 15 min) e o limite atual é 60 por IP, somando todas as reservas daquele IP.

- [ ] **Step 1: Teste que falha.** Em `booking-public-get.test.ts`, com o app montado com `@fastify/rate-limit` (seguir o que `apps/api/src/__tests__/rate-limit.test.ts` faz para registrar o plugin):

```ts
it('uma sessão de checkout (181 consultas da mesma reserva) não recebe 429', async () => {
  for (let i = 0; i < 181; i++) {
    const res = await app.inject({
      method: 'GET',
      url: `/tenants/capi/bookings/${BOOKING_ID}?email=a@b.com`,
    })
    expect(res.statusCode).toBe(200)
  }
})

it('a 241ª consulta da mesma reserva em 15 min recebe 429', async () => {
  let last = 0
  for (let i = 0; i < 241; i++) {
    last = (
      await app.inject({ method: 'GET', url: `/tenants/capi/bookings/${BOOKING_ID}?email=a@b.com` })
    ).statusCode
  }
  expect(last).toBe(429)
})

it('consultas de outra reserva no mesmo IP usam outro balde', async () => {
  // 240 consultas da reserva A, depois 1 da reserva B → 200
})
```

- [ ] **Step 2: Rodar e ver falhar.** `pnpm -C apps/api exec vitest run src/__tests__/booking-public-get.test.ts` → o primeiro teste falha com 429 na 61ª consulta.

- [ ] **Step 3: Fix.** Em `admin.route.ts`, na config da rota: `max: 240`, `timeWindow: '15 minutes'`, `keyGenerator: (req) => \`booking-get:ip:${clientIp(req)}:${(req.params as { id?: string }).id ?? ''}\``.

- [ ] **Step 4: Rodar e ver passar.** Mesmo comando → PASS. Depois `pnpm -C apps/api exec vitest run src/__tests__/rate-limit.test.ts` → PASS.

- [ ] **Step 5: Parar.** Commit sugerido: `fix(api): limite da consulta pública de reserva comporta o polling do checkout`.

---

### Task 2: Checkout avisa quando não consegue atualizar o status (G1-01, web)

**Files:**

- Modify: `apps/web/src/components/ui/CheckoutClient.tsx:94-108` (polling) e o bloco de alertas a partir da linha 250
- Test: `apps/web/src/components/ui/__tests__/CheckoutClient.test.tsx`

**Interfaces:**

- Consumes: `GET /api/{slug}/bookings/{id}/status?email=` → `{ status: string }` (inalterado).

- [ ] **Step 1: Teste que falha.**

```tsx
it('polling com erro mostra aviso e o botão atualiza o status', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const pending = {
    id: 'ckabcdefgh0000000000xy9z12',
    status: 'PENDING',
    pax: 2,
    expiresAt: new Date(Date.now() + 20 * 60_000).toISOString(),
    qrCode: 'pix-code',
    paymentUrl: null,
    slot: { startsAt: '2027-01-04T11:00:00.000Z', package: { name: 'Trilha' } },
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response(JSON.stringify(pending), { status: 200 })) // carga inicial
    .mockResolvedValueOnce(new Response('{}', { status: 429 })) // 1º polling
    .mockResolvedValue(new Response(JSON.stringify({ status: 'CONFIRMED' }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)

  render(<CheckoutClient slug="capi" bookingId={pending.id} email="a@b.com" />)
  await screen.findByText('Pague via PIX')
  await vi.advanceTimersByTimeAsync(5000)

  expect(await screen.findByText('Não conseguimos atualizar o status')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Atualizar status' }))
  expect(await screen.findByText('Pagamento confirmado!')).toBeInTheDocument()
  expect(screen.queryByText('Não conseguimos atualizar o status')).toBeNull()
})

it('polling que lança erro de rede também mostra o aviso', async () => {
  /* 2ª chamada: mockRejectedValueOnce */
})
```

Restaurar timers reais no `afterEach`.

- [ ] **Step 2: Rodar e ver falhar.** `pnpm -C apps/web exec vitest run src/components/ui/__tests__/CheckoutClient.test.tsx` → falha: texto do aviso não encontrado.

- [ ] **Step 3: Fix.** Em `CheckoutClient.tsx`:
  - novo estado `const [pollFailed, setPollFailed] = useState(false)`;
  - `pollStatus`: `setPollFailed(true)` quando `!res.ok` e no `catch`; `setPollFailed(false)` quando a resposta é ok. O intervalo de 5 s não muda e continua rodando depois de uma falha;
  - no bloco de alertas, quando `pollFailed && isPending && !isExpired`, renderizar o `Alert` que a tela já usa:

```tsx
<Alert
  tone="warning"
  title="Não conseguimos atualizar o status"
  action={
    <Button variant="secondary" size="sm" onClick={() => void pollStatus()}>
      Atualizar status
    </Button>
  }
>
  Se você já pagou, toque em atualizar. Seu pagamento não se perde.
</Alert>
```

- [ ] **Step 4: Rodar e ver passar.** Mesmo comando → PASS (incluindo os dois testes que já existiam).

- [ ] **Step 5: Parar.** Verificação manual pelo dono no celular (largura 360 px): o aviso não quebra o layout. Commit sugerido: `fix(web): checkout avisa quando a atualização do status falha`.

---

### Task 3: PIX com prazo cheio e reserva expirando depois dele (G1-02)

**Files:**

- Modify: `apps/api/src/services/payment.service.ts:15-114`
- Modify: `apps/api/src/modules/bookings/booking.service.ts` (chamada a `createPixPayment` e o `booking.update` logo depois)
- Modify: `apps/api/src/modules/bookings/routes/repay.route.ts:106-117`
- Modify: `apps/api/src/modules/bookings/expiry.job.ts` (filtro do `findMany` em `expirePending`)
- Create: `apps/api/src/services/payment.create.test.ts`
- Test: `apps/api/src/modules/bookings/expiry.job.test.ts`, `apps/api/src/__tests__/bookings-create.test.ts`, `apps/api/src/__tests__/self-service.test.ts`

**Interfaces:**

- Produces:
  - `CreatePixPaymentInput` perde `expiresAt?: Date` e ganha `expiresInMinutes: number` (obrigatório).
  - `createPixPayment(input): Promise<PixPaymentResult>` — `result.expiresAt` é o vencimento enviado ao MP, calculado **uma vez**, no início de `createPixPayment`, como `Date.now() + expiresInMinutes * 60_000`.
  - `export const EXPIRY_GRACE_MS = 5 * 60_000` em `expiry.job.ts`.
  - `Booking.expiresAt` passa a significar "vencimento do PIX". É o que o checkout mostra na contagem regressiva. O job libera a vaga `EXPIRY_GRACE_MS` depois.

Contexto: hoje `expiresAt` é calculado antes da transação e reusado como `date_of_expiration`, então chega ao MP com menos de 30 min (mínimo do MP), e a reserva expira no mesmo instante do PIX.

- [ ] **Step 1: Testes que falham — serviço de pagamento.** Criar `payment.create.test.ts` mockando `mercadopago` (`Payment.create` como `vi.fn()`), com `process.env.MP_ACCESS_TOKEN = 'test'` e `vi.useFakeTimers()`:

```ts
it('envia ao MP um vencimento de expiresInMinutes a partir do momento da chamada', async () => {
  vi.setSystemTime(new Date('2027-01-01T12:00:00.000Z'))
  create.mockResolvedValue(mpResponse())
  const r = await createPixPayment({ ...base, expiresInMinutes: 30 })
  expect(create.mock.calls[0][0].body.date_of_expiration).toBe('2027-01-01T12:30:00.000Z')
  expect(r.expiresAt.toISOString()).toBe('2027-01-01T12:30:00.000Z')
})

it('as retentativas enviam o mesmo vencimento da primeira', async () => {
  create.mockRejectedValueOnce(new Error('timeout')).mockResolvedValue(mpResponse())
  const p = createPixPayment({ ...base, expiresInMinutes: 30 })
  await vi.advanceTimersByTimeAsync(600)
  await p
  expect(create.mock.calls[1][0].body.date_of_expiration).toBe(
    create.mock.calls[0][0].body.date_of_expiration,
  )
})
```

`base = { bookingId: 'b1', transactionAmount: 300, description: 'x', customerEmail: 'a@b.com', customerCpf: '52998224725' }`; `mpResponse()` devolve `id`, `point_of_interaction.transaction_data.{ticket_url, qr_code}`.

- [ ] **Step 2: Testes que falham — chamadores e job.**
  - `bookings-create.test.ts`: `createPixPayment` é chamado com `expiresInMinutes: 30` e sem a propriedade `expiresAt`; o `booking.update` seguinte recebe `data` contendo `expiresAt` igual ao `expiresAt` devolvido pelo mock de `createPixPayment`.
  - `self-service.test.ts` (repay): `createPixPayment` é chamado com `expiresInMinutes: 30` e sem `expiresAt`.
  - `expiry.job.test.ts`, com `vi.setSystemTime(new Date('2027-01-01T12:00:00.000Z'))`: `booking.findMany` é chamado com `where.expiresAt` igual a `{ lte: new Date('2027-01-01T11:55:00.000Z') }`.

- [ ] **Step 3: Rodar e ver falhar.** `pnpm -C apps/api exec vitest run src/services/payment.create.test.ts src/modules/bookings/expiry.job.test.ts src/__tests__/bookings-create.test.ts src/__tests__/self-service.test.ts` → os testes novos falham.

- [ ] **Step 4: Fix.**
  - `payment.service.ts`: trocar o campo na interface (atualizando o comentário), calcular o vencimento uma vez em `createPixPayment` antes do laço e passá-lo a `attemptCreatePayment(input, expiresAt)`. Remover o fallback de 24h.
  - `booking.service.ts`: passar `expiresInMinutes: expiryMinutes` e incluir `expiresAt: paymentResult.expiresAt` no `data` do `booking.update` que grava `paymentId`. O `expiresAt` inicial gravado na transação fica como está (cobre a falha desse `update`).
  - `repay.route.ts`: passar `expiresInMinutes: expiryMinutes` no lugar de `expiresAt`. A gravação `expiresAt: paymentResult.expiresAt` já existe.
  - `expiry.job.ts`: exportar `EXPIRY_GRACE_MS` e usar `expiresAt: { lte: new Date(Date.now() - EXPIRY_GRACE_MS) }`.

- [ ] **Step 5: Rodar e ver passar.** Mesmo comando do Step 3 → PASS. Depois `pnpm -C apps/api run typecheck` → sem erros (confirma que não sobrou chamador com `expiresAt`).

- [ ] **Step 6: Suíte da API.** `pnpm -C apps/api test` → todos passam. Outros testes que mockam `createPixPayment` com `expiresAt` na chamada devem ser ajustados para `expiresInMinutes`.

- [ ] **Step 7: Parar.** Commit sugerido: `fix(api): PIX com prazo cheio e reserva expirando 5 min depois dele`.

---

### Task 4: Webhook só confirma o pagamento atual, em BRL e no valor gravado (G1-03)

**Files:**

- Modify: `apps/api/src/modules/webhooks/webhooks.routes.ts:65-78` (tipo), `:187-236` (`handleApproved`), `:377-380` (chamada)
- Test: `apps/api/src/modules/webhooks/webhooks.flow.test.ts`

**Interfaces:**

- Produces (internos ao arquivo):
  - `type ApprovedPayment = { id: string; amountCents: number | null; currency: string | null }`
  - `function paymentMismatch(booking: WebhookBooking, payment: ApprovedPayment): 'pagamento-antigo' | 'valor-divergente' | null`
  - `handleApproved(app, booking, payment: ApprovedPayment, retried = false)`
  - `WebhookBooking` ganha `amount: unknown | null` (Decimal do Prisma).

Regra de `paymentMismatch`, nesta ordem:

1. `booking.paymentId` preenchido e diferente de `payment.id` → `'pagamento-antigo'`;
2. `payment.currency !== 'BRL'` → `'valor-divergente'`;
3. `booking.amount != null` e `Math.round(Number(booking.amount) * 100) !== payment.amountCents` → `'valor-divergente'`;
4. senão `null`.

Aplicação: nos ramos `PENDING` e `EXPIRED` de `handleApproved`, antes de qualquer transição. Havendo divergência, a reserva não muda e o pagamento recebido é estornado com `refundWithAlert(app, booking.id, payment.id, motivo)`; para `'valor-divergente'`, também `Sentry.captureMessage` com `bookingId`, `paymentId`, valor esperado e recebido. Os ramos `CANCELLED` e `CONFIRMED` ficam como estão.

- [ ] **Step 1: Ajustar as fixtures do arquivo de teste.** `booking()` ganha `amount: 300`. Criar `approved(over = {})` que devolve `{ status: 'approved', external_reference: 'b1', transaction_amount: 300, currency_id: 'BRL', ...over }` e usá-lo nos testes existentes que hoje passam `{ status: 'approved', external_reference: 'b1' }`. O mock de `Sentry` ganha `captureMessage: vi.fn()`.

- [ ] **Step 2: Testes que falham.** Novo `describe('conferência do pagamento aprovado')`:

```ts
it('PENDING com valor menor → não confirma e estorna', async () => {
  db.booking.findFirst.mockResolvedValue(booking())
  paymentGet.mockResolvedValue(approved({ transaction_amount: 1 }))
  const res = await post()
  expect(res.statusCode).toBe(200)
  expect(db.booking.updateMany).not.toHaveBeenCalled()
  expect(refundPayment).toHaveBeenCalledWith(PAYMENT_ID)
  expect(Sentry.captureMessage).toHaveBeenCalled()
})
it('PENDING com moeda diferente de BRL → não confirma e estorna', ...)          // currency_id: 'USD'
it('PENDING cujo pagamento atual é outro (repagamento) → estorna o antigo, reserva segue PENDING', ...) // booking({ paymentId: '999' })
it('PENDING sem paymentId gravado ainda → confirma', ...)                        // booking({ paymentId: null }), updateMany count 1
it('PENDING de reserva legada sem amount → confirma', ...)                       // booking({ amount: null })
it('valor com centavos (1000.10 no banco, 1000.1 do MP) → confirma', ...)        // booking({ amount: '1000.10' }), approved({ transaction_amount: 1000.1 })
it('EXPIRED pago por um PIX que não é o atual → estorna sem tentar reativar', async () => {
  db.booking.findFirst.mockResolvedValue(booking({ status: 'EXPIRED', paymentId: '999' }))
  paymentGet.mockResolvedValue(approved())
  await post()
  expect(db.$transaction).not.toHaveBeenCalled()
  expect(refundPayment).toHaveBeenCalledWith(PAYMENT_ID)
})
it('EXPIRED com valor divergente → estorna sem reativar', ...)
it('falha no estorno da divergência → 500 e evento não marcado como processado', ...) // refundPayment rejeita
```

- [ ] **Step 3: Rodar e ver falhar.** `pnpm -C apps/api exec vitest run src/modules/webhooks/webhooks.flow.test.ts` → os testes de estorno falham (hoje a reserva é confirmada).

- [ ] **Step 4: Fix.** Implementar `ApprovedPayment`, `paymentMismatch` e a aplicação descrita acima. Na chamada (passo 7 do handler):

```ts
await handleApproved(app, booking, {
  id: paymentId,
  amountCents:
    payment.transaction_amount == null ? null : Math.round(payment.transaction_amount * 100),
  currency: payment.currency_id ?? null,
})
```

Dentro de `handleApproved`, `paymentId` vira `payment.id`; a reavaliação recursiva repassa `payment`.

- [ ] **Step 5: Rodar e ver passar.** Mesmo comando → PASS, incluindo os 16 testes que já existiam. Depois `pnpm -C apps/api exec vitest run src/modules/webhooks src/__tests__/webhooks.test.ts` → PASS (ajustar fixtures de `approved` em `webhooks.test.ts` e `webhooks.notify.test.ts` se dependerem de confirmação).

- [ ] **Step 6: Parar.** Commit sugerido: `fix(api): webhook confere pagamento atual, moeda e valor antes de confirmar`.

---

### Task 5: Formulário de reserva envia chave de idempotência (G1-04)

**Files:**

- Modify: `apps/web/src/components/ui/BookingForm.tsx` (`handleSubmit`)
- Modify: `apps/web/app/api/[slug]/bookings/route.ts:19-23`
- Test: `apps/web/src/components/ui/__tests__/BookingForm.test.tsx`
- Create: `apps/web/app/api/[slug]/bookings/route.test.ts`

**Interfaces:**

- Consumes: `POST /tenants/:slug/bookings` da API já lê o header `Idempotency-Key`; mesma chave com mesmo slot, pax e e-mail devolve a mesma reserva (200), e com dados diferentes devolve 409.
- Produces: `POST /api/{slug}/bookings` repassa `Idempotency-Key` quando presente.

Regra da chave no formulário (guardada em `useRef<{ key: string; signature: string } | null>`):

- `signature` = `JSON.stringify` do corpo enviado;
- se não há chave ou a `signature` mudou → nova chave com `crypto.randomUUID()`;
- depois de **qualquer resposta HTTP** (ok ou erro) → limpar a chave;
- se o `fetch` lançar (rede caiu, resultado desconhecido) → manter a chave, para o reenvio ser reconhecido.

- [ ] **Step 1: Testes que falham — formulário.**

```tsx
it('envia Idempotency-Key e reusa a mesma chave ao reenviar depois de erro de rede', async () => {
  const fetchMock = vi.fn()
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValue(new Response(JSON.stringify({ id: 'ckabcdefgh0000000000xy9z12' }), { status: 201 }))
  // preencher, enviar, ver o erro, enviar de novo
  const k1 = fetchMock.mock.calls[0][1].headers['Idempotency-Key']
  const k2 = fetchMock.mock.calls[1][1].headers['Idempotency-Key']
  expect(k1).toMatch(/^[0-9a-f-]{36}$/)
  expect(k2).toBe(k1)
})
it('depois de uma resposta HTTP de erro, o reenvio usa chave nova', ...)       // 1ª resposta: status 502
it('mudar a quantidade de pessoas gera chave nova mesmo após erro de rede', ...)
```

- [ ] **Step 2: Teste que falha — handler do web.** `route.test.ts`, mockando `next-auth/jwt` (`getToken` → `null`) e `fetch`:

```ts
it('repassa Idempotency-Key para a API', async () => {
  const req = new NextRequest('http://localhost/api/capi/bookings', {
    method: 'POST', body: '{}', headers: { 'Idempotency-Key': 'abc-123', 'Content-Type': 'application/json' },
  })
  await POST(req, { params: Promise.resolve({ slug: 'capi' }) })
  expect(fetchMock.mock.calls[0][1].headers['Idempotency-Key']).toBe('abc-123')
})
it('sem o header, não envia Idempotency-Key', ...)
it('ignora chave com mais de 100 caracteres', ...)
```

- [ ] **Step 3: Rodar e ver falhar.** `pnpm -C apps/web exec vitest run src/components/ui/__tests__/BookingForm.test.tsx "app/api/[slug]/bookings/route.test.ts"` → falham: header ausente.

- [ ] **Step 4: Fix.** Implementar a regra da chave em `handleSubmit` e, no handler, `const key = req.headers.get('idempotency-key')?.trim(); if (key && key.length <= 100) headers['Idempotency-Key'] = key`.

- [ ] **Step 5: Rodar e ver passar.** Mesmo comando → PASS, incluindo os 6 testes existentes do formulário.

- [ ] **Step 6: Parar.** Commit sugerido: `fix(web): formulário de reserva envia chave de idempotência`.

---

### Fecho do grupo

- [ ] `pnpm -C apps/api run typecheck` → sem erros
- [ ] `pnpm -C apps/api run lint` → 0 erros
- [ ] `pnpm -C apps/api test` → todos passam
- [ ] `pnpm -C apps/web run typecheck` → sem erros
- [ ] `pnpm -C apps/web test` → todos passam
- [ ] `pnpm -C apps/web exec eslint src/components/ui/CheckoutClient.tsx src/components/ui/BookingForm.tsx "app/api/[slug]/bookings/route.ts"` → nenhum erro novo (o lint geral do web já falha com 25 erros, tratados no grupo 6; `CheckoutClient.tsx` tem um deles, que não é deste grupo)
- [ ] Parar e entregar ao dono: resumo do que mudou por task e os commits sugeridos. Conferência no sandbox do Mercado Pago (prazo mínimo do PIX, sequência de webhooks) fica no item G6-02.
