# Grupo 5 — Saber quando algo falha: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Toda falha real da API chega ao Sentry com contexto, erro do cliente (4xx) responde com o status certo sem poluir o Sentry, e nenhum job derruba o processo em silêncio.

**Architecture:** Cinco correções isoladas na API (itens G5-01 a G5-05 do spec), cada uma com o teste que reproduz o defeito antes do fix. A única extração de código é a do error handler e das opções do rate limit global para fora de `app.ts`, porque `app.ts` chama `listen()` ao ser importado e não pode ser carregado em teste. O G5-06 é ação do dono e está no fim, fora das tasks.

**Tech Stack:** Fastify 5.8, `@fastify/rate-limit` 10.3, `@sentry/node` 8.55, Zod, Vitest com Prisma mockado.

**Spec:** `docs/superpowers/specs/2026-12-01-prontidao-producao-design.md` (seção 7, Grupo 5)

## Global Constraints

- Um item do spec por task; não "melhorar" código vizinho.
- Teste que reproduz o defeito primeiro, visto falhar, depois o fix.
- **Não commitar** (nem `git add`, `stash`, `checkout`, `restore`). Ao fim do grupo, parar: o dono testa e commita. As mensagens sugeridas estão no fim de cada task.
- Mensagens de erro em português. IDs são CUID.
- Nenhuma chamada real ao Sentry, ao Mercado Pago ou ao Resend em teste: `../shared/sentry` (ou `@sentry/node`) sempre mockado.
- **Banco:** o `DATABASE_URL` de `apps/api/.env` não é banco de teste. Nenhum comando deste plano roda `prisma migrate` ou SQL contra ele. Este grupo não tem migration.
- Só a API muda. Nenhum arquivo de `apps/web` é tocado.
- Comandos: `cd apps/api && corepack pnpm exec vitest run <arquivo>` (ou `pnpm exec`, se estiver no PATH). `corepack pnpm -C apps/api exec vitest` não funciona.
- Fecho de cada task: o arquivo de teste da task passa e `corepack pnpm -C apps/api run typecheck` passa.

## Fatos do código que o plano usa

Conferidos em `80181bd`:

1. `Sentry.setupFastifyErrorHandler(app)` (`app.ts:89`), na versão 8.55.2, registra um hook `onError` que chama `captureException` para **todo** erro, sem filtro por status. Hoje todo `AppError` 4xx e todo 429 vão para o Sentry, apesar do comentário em `app.ts:224`. O SDK ignora a segunda captura do **mesmo objeto** de erro, então capturar no hook e no handler não duplica.
2. `@fastify/rate-limit` faz `throw params.errorResponseBuilder(req, ctx)`: o que chega ao error handler é um **objeto simples** `{ statusCode: 429, error, message }`, não um `Error`. Por isso cai no ramo "inesperado" e vira 500.
3. JSON malformado chega ao handler como erro do Fastify com `statusCode: 400`, `code: 'FST_ERR_CTP_INVALID_JSON_BODY'` e mensagem em inglês.
4. `app.ts` chama `start()` na importação. Teste não pode importar `app.ts`.
5. `createTokenCleanupJob` (`modules/auth/token.service.ts:98`) já tem `try/catch`; os jobs de expiração e de resumo não têm. Uma rejeição em `onTick` vira `unhandledRejection` e derruba o processo.

## Review Focus

Condições que o spec implica e que nenhum teste pedido por ele cobre. Cada uma tem o teste na task dona do código.

1. **`AppError` 4xx continua indo para o Sentry pelo hook do SDK**, mesmo com o handler corrigido. O filtro tem de estar no `beforeSend`. Teste na Task 2 (`dropClientErrors`).
2. **`AppError` 5xx (502 do pagamento, 500 de upload) não pode ser descartado junto com os 4xx**, e a resposta mantém o status e a mensagem do `AppError`. Testes na Task 2.
3. **O 429 perde os cabeçalhos `retry-after` e `x-ratelimit-*`** se o handler recriar a resposta do zero. Teste na Task 2.
4. **Falha do PIX gera dois eventos no Sentry** (um do serviço, outro do `AppError` 502 no handler) se forem objetos diferentes. Tem de ser o mesmo objeto, com a causa anexada. Teste na Task 3.
5. **Produção sem `RESEND_API_KEY`:** o código de troca de e-mail não é enviado nem logado, e a rota responde 202 como se tivesse enviado. Tem de ficar um `log.error` sem o código. Teste na Task 4.
6. **Lock do job falha antes do `findMany`** (banco fora do ar): o `try/catch` tem de cobrir o `withAdvisoryXactLock`, não só o corpo. Teste na Task 5.

---

### Task 1: `SENTRY_DSN` obrigatório em produção (G5-01)

**Files:**

- Modify: `apps/api/src/shared/env.ts:3-55`
- Modify: `apps/api/.env.example:64`
- Test (create): `apps/api/src/shared/env.test.ts`

**Interfaces:**

- Produces: `export const envSchema` (hoje é `const`, não exportado). `validateEnv()` não muda de assinatura.

- [ ] **Step 1: Escrever o teste que falha**

```ts
import { describe, it, expect } from 'vitest'
import { envSchema } from './env'

const base = {
  DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/x',
  JWT_SECRET: 'x'.repeat(32),
  MP_ACCESS_TOKEN: 't',
  MP_WEBHOOK_SECRET: 's',
  CPF_SECRET: 'c',
  ANONYMIZATION_SALT: 'a',
  CLOUDFLARE_ACCOUNT_ID: 'acc',
  CLOUDFLARE_API_TOKEN: 'tok',
  R2_BUCKET_NAME: 'b',
  R2_PUBLIC_URL: 'https://r2.example',
}
const prod = {
  ...base,
  NODE_ENV: 'production',
  CORS_ORIGIN: 'https://capi.example',
  R2_CREDENTIALS_BUCKET: 'cred',
}
const DSN = 'https://key@o1.ingest.sentry.io/1'

describe('envSchema — SENTRY_DSN', () => {
  it('produção sem SENTRY_DSN é inválida e aponta a variável', () => {
    const r = envSchema.safeParse(prod)
    expect(r.success).toBe(false)
    expect(r.error!.issues.map((i) => i.path.join('.'))).toContain('SENTRY_DSN')
  })
  it('produção com SENTRY_DSN é válida', () => {
    expect(envSchema.safeParse({ ...prod, SENTRY_DSN: DSN }).success).toBe(true)
  })
  it('desenvolvimento sem SENTRY_DSN é válido', () => {
    expect(envSchema.safeParse(base).success).toBe(true)
  })
  it('SENTRY_DSN que não é URL é inválido em qualquer ambiente', () => {
    expect(envSchema.safeParse({ ...base, SENTRY_DSN: 'abc' }).success).toBe(false)
  })
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd apps/api && corepack pnpm exec vitest run src/shared/env.test.ts`
Expected: FAIL (`envSchema` não é exportado).

- [ ] **Step 3: Implementar em `env.ts`**

Exportar `envSchema`. Acrescentar ao objeto `SENTRY_DSN: z.string().url().optional()`. No `superRefine`, depois do bloco do `R2_CREDENTIALS_BUCKET`, um `addIssue` com `path: ['SENTRY_DSN']` e a mensagem exata `'SENTRY_DSN é obrigatório em produção (sem ele nenhum erro chega ao monitoramento)'`.

- [ ] **Step 4: Atualizar `.env.example:64`**

Trocar o comentário da linha por duas linhas:

```
# Obrigatório em produção: sem ele a API não sobe
# SENTRY_DSN=https://your-key@sentry.io/your-project-id
```

- [ ] **Step 5: Rodar e ver passar**

Run: `cd apps/api && corepack pnpm exec vitest run src/shared/env.test.ts`
Expected: 4 passed.

- [ ] **Step 6: Mensagem de commit sugerida (o dono commita)**

`fix(api): SENTRY_DSN obrigatorio em producao`

> **Aviso para o dono antes do deploy:** com esta task, a API não sobe em produção se `SENTRY_DSN` não estiver no serviço da API no Railway.

---

### Task 2: Erro 4xx responde com o próprio status e não vai para o Sentry (G5-02)

**Files:**

- Create: `apps/api/src/shared/errors/error-handler.ts`
- Create: `apps/api/src/shared/utils/global-rate-limit.ts`
- Modify: `apps/api/src/app.ts:118-137` (opções do rate limit) e `:222-240` (handler)
- Modify: `apps/api/src/shared/sentry.ts`
- Test (create): `apps/api/src/__tests__/error-handler.test.ts`
- Test (create): `apps/api/src/shared/sentry.test.ts`

Não mexer em `src/__tests__/sentry.test.ts` nem em `src/__tests__/helpers/build-app.ts`: eles têm uma cópia própria do handler e continuam passando.

**Interfaces:**

- Produces:
  - `export function errorHandler(err: unknown, request: FastifyRequest, reply: FastifyReply): void` em `error-handler.ts`.
  - `export const globalRateLimit: RateLimitPluginOptions` em `global-rate-limit.ts` — o mesmo objeto que hoje está inline em `app.ts:118-137`, sem mudar nenhum valor.
  - `export function dropClientErrors(event: ErrorEvent, hint: EventHint): ErrorEvent | null` em `sentry.ts`, usado como `beforeSend` no `Sentry.init`.

**Regra do handler (substitui `app.ts:222-240`):**

| Erro                                                                                    | Status respondido | Corpo                                     | Log     | Sentry                                          |
| --------------------------------------------------------------------------------------- | ----------------- | ----------------------------------------- | ------- | ----------------------------------------------- |
| `statusCode` numérico de 400 a 499, com `code` começando em `FST_`                      | o `statusCode`    | `{ message: 'Requisição inválida' }`      | `warn`  | não                                             |
| `statusCode` numérico de 400 a 499, demais (inclui `AppError` e o objeto do rate limit) | o `statusCode`    | `{ message: err.message }`                | `warn`  | não                                             |
| `AppError` com status ≥ 500                                                             | o `statusCode`    | `{ message: err.message }`                | `error` | sim, com o escopo atual (tenant, usuário, rota) |
| Qualquer outro                                                                          | 500               | `{ message: 'Erro interno do servidor' }` | `error` | sim, com o escopo atual                         |

O bloco `Sentry.withScope` de hoje (tags `tenant_slug`, `route`, usuário) é movido sem alteração. Cabeçalhos já postos no `reply` não são removidos.

**Regra do `dropClientErrors`:** devolve `null` quando `hint.originalException` tem `statusCode` numérico menor que 500; senão devolve o `event`.

- [ ] **Step 1: Escrever os testes que falham — `src/shared/sentry.test.ts`**

```ts
import { describe, it, expect } from 'vitest'
import { dropClientErrors } from './sentry'
import { AppError } from './errors/AppError'

const event = { event_id: 'e1' } as any

describe('dropClientErrors', () => {
  it('descarta AppError 4xx', () => {
    expect(
      dropClientErrors(event, { originalException: new AppError('SLOT_NOT_FOUND', 404) }),
    ).toBeNull()
  })
  it('descarta o objeto 429 do rate limit', () => {
    expect(
      dropClientErrors(event, { originalException: { statusCode: 429, message: 'x' } }),
    ).toBeNull()
  })
  it('mantém AppError 5xx', () => {
    expect(
      dropClientErrors(event, {
        originalException: new AppError('Serviço de pagamento indisponível', 502),
      }),
    ).toBe(event)
  })
  it('mantém erro sem statusCode', () => {
    expect(dropClientErrors(event, { originalException: new Error('boom') })).toBe(event)
  })
  it('mantém evento sem exceção original (captureMessage)', () => {
    expect(dropClientErrors(event, {})).toBe(event)
  })
})
```

- [ ] **Step 2: Escrever os testes que falham — `src/__tests__/error-handler.test.ts`**

App de teste: `Fastify({ logger: false })`, `register(rateLimit, globalRateLimit)`, `setErrorHandler(errorHandler)`, e quatro rotas: `POST /eco` (devolve o corpo), `GET /ok`, `GET /negocio` (`throw new AppError('SLOT_NOT_FOUND', 404)`), `GET /pagamento` (`throw new AppError('Serviço de pagamento indisponível', 502)`), `GET /boom` (`throw new Error('segredo interno')`). Mock de `../shared/sentry` com `Sentry.captureException` e `Sentry.withScope` (o `withScope` chama o callback com `{ setTag: vi.fn(), setUser: vi.fn() }`). Um app novo por teste, para o balde do rate limit não vazar.

```ts
it('JSON malformado responde 400 em português e não vai ao Sentry', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/eco',
    headers: { 'content-type': 'application/json' },
    payload: '{"a":',
  })
  expect(res.statusCode).toBe(400)
  expect(res.json()).toEqual({ message: 'Requisição inválida' })
  expect(Sentry.captureException).not.toHaveBeenCalled()
})

it('estouro do rate limit global responde 429 com retry-after e não vai ao Sentry', async () => {
  for (let i = 0; i < 100; i++) await app.inject({ method: 'GET', url: '/ok' })
  const res = await app.inject({ method: 'GET', url: '/ok' })
  expect(res.statusCode).toBe(429)
  expect(res.json().message).toMatch(/^Muitas requisições/)
  expect(res.headers['retry-after']).toBeDefined()
  expect(Sentry.captureException).not.toHaveBeenCalled()
})

it('AppError 4xx mantém status e mensagem, sem Sentry', async () => {
  const res = await app.inject({ method: 'GET', url: '/negocio' })
  expect(res.statusCode).toBe(404)
  expect(res.json()).toEqual({ message: 'SLOT_NOT_FOUND' })
  expect(Sentry.captureException).not.toHaveBeenCalled()
})

it('AppError 5xx mantém status e mensagem e vai ao Sentry', async () => {
  const res = await app.inject({ method: 'GET', url: '/pagamento' })
  expect(res.statusCode).toBe(502)
  expect(res.json()).toEqual({ message: 'Serviço de pagamento indisponível' })
  expect(Sentry.captureException).toHaveBeenCalledTimes(1)
})

it('erro inesperado responde 500 genérico, sem vazar a mensagem, e vai ao Sentry', async () => {
  const res = await app.inject({ method: 'GET', url: '/boom' })
  expect(res.statusCode).toBe(500)
  expect(res.json()).toEqual({ message: 'Erro interno do servidor' })
  expect(Sentry.captureException).toHaveBeenCalledWith(
    expect.objectContaining({ message: 'segredo interno' }),
  )
})
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `cd apps/api && corepack pnpm exec vitest run src/shared/sentry.test.ts src/__tests__/error-handler.test.ts`
Expected: FAIL (módulos e exports não existem).

- [ ] **Step 4: Implementar**

1. `global-rate-limit.ts`: mover o objeto de opções de `app.ts:118-137` para `globalRateLimit`, com os imports de `clientIp` e `isInternalWithoutClient` que ele usa. Em `app.ts`: `app.register(rateLimit, globalRateLimit)`.
2. `error-handler.ts`: `errorHandler` conforme a tabela. Em `app.ts`: `app.setErrorHandler(errorHandler)`. Remover de `app.ts` os imports que ficarem sem uso.
3. `sentry.ts`: `dropClientErrors` e `beforeSend: dropClientErrors` no `Sentry.init`.

- [ ] **Step 5: Rodar e ver passar**

Run: `cd apps/api && corepack pnpm exec vitest run src/shared/sentry.test.ts src/__tests__/error-handler.test.ts src/__tests__/sentry.test.ts src/__tests__/rate-limit.test.ts`
Expected: todos passam.

- [ ] **Step 6: Mensagem de commit sugerida**

`fix(api): erro 4xx responde com o proprio status e fica fora do Sentry`

---

### Task 3: Falha na criação do PIX chega ao Sentry com a reserva (G5-03)

**Files:**

- Modify: `apps/api/src/services/payment.service.ts:96-116`
- Test: `apps/api/src/services/payment.create.test.ts`

**Interfaces:**

- Consumes: `Sentry` de `../shared/sentry`; `paymentsFailedCounter` de `../shared/metrics` (já importado).
- Produces: nenhuma mudança de assinatura. `createPixPayment` continua lançando `AppError('Serviço de pagamento indisponível', 502)`.

**Regra:** depois da terceira tentativa falhar, o `AppError` 502 é criado **uma vez**, recebe a última falha como `cause`, é enviado com `Sentry.captureException(error, { tags: { flow: 'create_pix' }, extra: { bookingId: input.bookingId } })`, o contador recebe `paymentsFailedCounter.add(1, { reason: 'create_pix_failed' })`, e esse mesmo objeto é lançado. Sendo o mesmo objeto, a captura do handler (Task 2) é ignorada pelo SDK e sobra um evento só. O `logger.error` existente fica.

- [ ] **Step 1: Escrever o teste que falha**

No topo do arquivo, junto dos outros mocks:

```ts
vi.mock('../shared/sentry', () => ({ Sentry: { captureException: vi.fn() } }))
```

Novo `describe` (o arquivo já usa fake timers; avançar o relógio para vencer os dois `sleep`):

```ts
describe('createPixPayment — falha definitiva', () => {
  it('reporta ao Sentry com a reserva, conta a falha e lança o mesmo erro reportado', async () => {
    const mpError = new Error('MP fora do ar')
    create.mockRejectedValue(mpError)

    const promise = createPixPayment({ ...base, expiresInMinutes: 30 }).catch((e) => e)
    await vi.runAllTimersAsync()
    const thrown = await promise

    expect(create).toHaveBeenCalledTimes(3)
    expect(thrown).toMatchObject({ statusCode: 502, message: 'Serviço de pagamento indisponível' })
    expect(thrown.cause).toBe(mpError)
    expect(Sentry.captureException).toHaveBeenCalledTimes(1)
    expect(Sentry.captureException).toHaveBeenCalledWith(thrown, {
      tags: { flow: 'create_pix' },
      extra: { bookingId: 'b1' },
    })
    expect(paymentsFailedCounter.add).toHaveBeenCalledWith(1, { reason: 'create_pix_failed' })
  })

  it('sucesso na segunda tentativa não reporta nada', async () => {
    create.mockRejectedValueOnce(new Error('instável')).mockResolvedValueOnce(mpResponse())
    const promise = createPixPayment({ ...base, expiresInMinutes: 30 })
    await vi.runAllTimersAsync()
    await expect(promise).resolves.toMatchObject({ paymentId: '123' })
    expect(Sentry.captureException).not.toHaveBeenCalled()
    expect(paymentsFailedCounter.add).not.toHaveBeenCalled()
  })
})
```

Importar `Sentry` de `../shared/sentry` e `paymentsFailedCounter` de `../shared/metrics` no teste.

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd apps/api && corepack pnpm exec vitest run src/services/payment.create.test.ts`
Expected: o primeiro teste novo FALHA (`captureException` não chamado).

- [ ] **Step 3: Implementar a regra em `payment.service.ts`**

- [ ] **Step 4: Rodar e ver passar**

Run: `cd apps/api && corepack pnpm exec vitest run src/services`
Expected: todos passam.

- [ ] **Step 5: Mensagem de commit sugerida**

`fix(api): falha na criacao do PIX chega ao Sentry com a reserva`

---

### Task 4: Código de troca de e-mail fora do stdout de produção (G5-04)

**Files:**

- Modify: `apps/api/src/modules/account/account.routes.ts:223-226`
- Test: `apps/api/src/modules/account/account.routes.test.ts`

**Regra (ramo sem Resend):**

- Fora de produção: `request.log.info` com a mesma informação de hoje (e-mail novo e código). Nenhum `console.log`.
- Em produção: `request.log.error('[email-change] RESEND_API_KEY ausente — código não enviado')`, **sem** o código e sem o e-mail. A resposta continua 202.

- [ ] **Step 1: Escrever os testes que falham**

Seguir a montagem de app e os mocks que o arquivo já usa para a rota de pedido de troca de e-mail, com `getResend` devolvendo `null`. Para ler o log, um hook no app de teste: `app.addHook('onRequest', async (req) => { req.log = fakeLog as any })`, com `fakeLog = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), child: () => fakeLog }`. Restaurar `process.env.NODE_ENV` no `afterEach`.

```ts
it('sem Resend, fora de produção: código vai para request.log, nunca para console.log', async () => {
  const spy = vi.spyOn(console, 'log').mockImplementation(() => {})
  const res = await requestEmailChange() // helper do arquivo ou inject equivalente
  expect(res.statusCode).toBe(202)
  expect(spy).not.toHaveBeenCalled()
  expect(JSON.stringify(fakeLog.info.mock.calls)).toMatch(/\d{6}/)
})

it('sem Resend, em produção: nenhum log contém o código e fica um erro registrado', async () => {
  process.env.NODE_ENV = 'production'
  const spy = vi.spyOn(console, 'log').mockImplementation(() => {})
  const res = await requestEmailChange()
  expect(res.statusCode).toBe(202)
  expect(spy).not.toHaveBeenCalled()
  const all = JSON.stringify([
    fakeLog.info.mock.calls,
    fakeLog.warn.mock.calls,
    fakeLog.error.mock.calls,
  ])
  expect(all).not.toMatch(/\d{6}/)
  expect(fakeLog.error).toHaveBeenCalledWith(
    '[email-change] RESEND_API_KEY ausente — código não enviado',
  )
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd apps/api && corepack pnpm exec vitest run src/modules/account/account.routes.test.ts`
Expected: os dois testes novos FALHAM (`console.log` é chamado).

- [ ] **Step 3: Implementar a regra em `account.routes.ts:223-226`**

- [ ] **Step 4: Rodar e ver passar**

Run: o mesmo comando do Step 2.
Expected: todos passam.

- [ ] **Step 5: Mensagem de commit sugerida**

`fix(api): codigo de troca de e-mail nao vai para o log em producao`

---

### Task 5: Job que falha não derruba o processo e avisa (G5-05)

**Files:**

- Modify: `apps/api/src/modules/bookings/expiry.job.ts:19-25`
- Modify: `apps/api/src/modules/notifications/digest.job.ts:13-92`
- Test: `apps/api/src/modules/bookings/expiry.job.test.ts`
- Test: `apps/api/src/modules/notifications/__tests__/digest.job.test.ts`

**Regra, igual nos dois jobs:** todo o corpo do `onTick` (incluindo a chamada a `withAdvisoryXactLock`) fica num `try/catch`. No `catch`: `app.log.error({ err }, '<prefixo> Job failed')` e `Sentry.captureException(err, { tags: { job: '<nome>' } })`. `onTick` nunca rejeita.

| Job       | Prefixo do log  | Tag `job`             |
| --------- | --------------- | --------------------- |
| expiração | `[cron:expiry]` | `booking-expiry`      |
| resumo    | `[cron:digest]` | `notification-digest` |

Dois usos não justificam um helper: `try/catch` inline em cada arquivo. Os `try/catch` internos que já existem (por reserva, por usuário) ficam como estão.

- [ ] **Step 1: Escrever os testes que falham**

Em cada arquivo de teste, acrescentar o mock (caminho relativo ao arquivo de teste):

```ts
vi.mock('../../shared/sentry', () => ({ Sentry: { captureException: vi.fn() } }))
// em __tests__/digest.job.test.ts o caminho é '../../../shared/sentry'
```

`expiry.job.test.ts`:

```ts
it('findMany rejeita: onTick não rejeita e reporta ao Sentry', async () => {
  const err = new Error('banco fora do ar')
  mockPrisma.booking.findMany.mockRejectedValue(err)
  const app = makeApp()
  await expect(createBookingExpiryJob(app).onTick()).resolves.toBeUndefined()
  expect(Sentry.captureException).toHaveBeenCalledWith(err, { tags: { job: 'booking-expiry' } })
  expect(app.log.error).toHaveBeenCalledWith({ err }, '[cron:expiry] Job failed')
})

it('o lock rejeita: onTick não rejeita e reporta ao Sentry', async () => {
  const err = new Error('sem conexão')
  vi.mocked(withAdvisoryXactLock).mockRejectedValueOnce(err)
  await expect(createBookingExpiryJob(makeApp()).onTick()).resolves.toBeUndefined()
  expect(Sentry.captureException).toHaveBeenCalledWith(err, { tags: { job: 'booking-expiry' } })
})

it('execução normal não reporta nada', async () => {
  mockPrisma.booking.findMany.mockResolvedValue([])
  await createBookingExpiryJob(makeApp()).onTick()
  expect(Sentry.captureException).not.toHaveBeenCalled()
})
```

`digest.job.test.ts`: os mesmos três casos com `createNotificationDigestJob`, `prisma.notification.findMany`, tag `notification-digest` e mensagem `'[cron:digest] Job failed'`, usando os mocks e helpers que o arquivo já tem.

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd apps/api && corepack pnpm exec vitest run src/modules/bookings/expiry.job.test.ts src/modules/notifications/__tests__/digest.job.test.ts`
Expected: os casos de rejeição FALHAM (a promessa rejeita).

- [ ] **Step 3: Implementar a regra nos dois jobs**

- [ ] **Step 4: Rodar e ver passar**

Run: o mesmo comando do Step 2.
Expected: todos passam.

- [ ] **Step 5: Mensagem de commit sugerida**

`fix(api): job que falha nao derruba o processo e avisa o Sentry`

---

## Fecho do grupo

- [ ] `corepack pnpm -C apps/api run typecheck` passa.
- [ ] `corepack pnpm -C apps/api run lint` passa com 0 erros (21 avisos já existiam).
- [ ] `cd apps/api && corepack pnpm exec vitest run`: todos passam (eram 1030 antes do grupo).
- [ ] `cd apps/web && corepack pnpm exec vitest run`: 296 de 296, sem mudança (o web não foi tocado).
- [ ] Parar. O dono testa e commita.

## G5-06 — Ações do dono (fora do código)

1. **Antes do deploy deste grupo:** confirmar que `SENTRY_DSN` está no serviço da API no Railway. Sem ele a API não sobe (Task 1).
2. **Monitor de uptime externo**, com verificação a cada 5 minutos e aviso por e-mail:
   - `GET https://<domínio da API>/health`, esperando 200;
   - `GET https://<domínio do web>/`, esperando 200.
     Serve o Uptime Monitoring do próprio Sentry (organização `capi-l0`) ou um serviço gratuito como UptimeRobot ou Better Stack.
3. **Alerta de erro no Sentry**, nos projetos `capi-api` e `capi-web`: regra "um novo problema é criado" com aviso por e-mail, e uma segunda regra para a tag `flow:create_pix` (falha de pagamento) com aviso imediato.
4. **Depois do deploy:** provocar um 404 de negócio (por exemplo, abrir uma reserva que não existe) e conferir que **não** aparece problema novo no `capi-api`.

## Fora deste grupo (anotado para não se perder)

- `createTokenCleanupJob` já não derruba o processo, mas não avisa o Sentry quando falha. O spec não o lista no G5-05.
- Upload de source maps para o Sentry (`SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`) depende do build no Railway e fica com o grupo 4.
- A resposta 429 do limite global passa a ser `{ message }` em vez de `{ statusCode, error, message }`. O web lê só `message`; conferir no teste manual do grupo 6.
