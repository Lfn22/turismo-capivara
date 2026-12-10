# E-mails com a marca CAPI: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Os 17 e-mails da API passam a sair com a moldura visual CAPI (direção B: topo branco com logo, corpo com etiqueta ocre, rodapé terra com contato), em HTML e em texto.

**Architecture:** Um módulo `shared/email-layout.ts` com `renderEmail(content) → { html, text, replyTo? }` gera a moldura e o texto a partir dos mesmos dados. Cada template em `modules/*/emails/` monta o conteúdo e chama `renderEmail`. As rotas espalham o resultado no `send()`. `EmailMessage` ganha `replyTo`.

**Tech Stack:** TypeScript, Fastify 5, Vitest 4, Brevo API v3 (fetch), Resend SDK v6.

**Spec:** `docs/superpowers/specs/2026-12-09-emails-marca-design.md`

## Global Constraints

- Contato oficial: `suportecapitur@gmail.com`, numa única constante `SUPPORT_EMAIL` em `shared/email-layout.ts`.
- Cores (copiadas do spec): fundo `#f7f5f2`; cartão `#ffffff`, borda `#e3ddd5`, raio 12px; texto `#1c1916`; secundário `#5f574e`; rótulos `#7d7469`; linhas `#efebe6`; etiqueta e botão `#9a621c`, texto do botão `#ffffff`; links `#82511a`; rodapé `#3d2415`, texto `#f7f5f2`, secundário `#cdc5bb`, filete `#5c3d2a`, e-mail em destaque `#e0ae63`; aviso com fundo `#fbf6ec` e borda `#edd09f`.
- Fontes: títulos `Georgia, 'Times New Roman', serif`; texto `Arial, Helvetica, sans-serif`.
- HTML de e-mail: `<table role="presentation">`, estilos inline, largura máxima de 600px, um `<style>` só para `@media (max-width:620px)`, sem JS nem CSS externo.
- Mobile: corpo com 15px ou mais, botão com altura de 44px ou mais (`padding:14px 28px; font-size:15px`).
- Tagline: `caminho entre quem explora e quem opera`. Site: `capiturismo.com.br`.
- Logo: `${webUrl()}/images/email/logo-email.png`, `alt="CAPI"`, `width="120"`.
- Assuntos atuais: não mudam.
- Brevo: um único corpo por envio (HTML quando houver). Esse comportamento atual **não muda**.
- Texto em PT-BR; mensagens de erro e logs existentes ficam como estão.
- Sem commits automáticos (regra do dono). O passo "Commit" de cada task vira "deixar pronto para o dono commitar", e o dono pediu execução num bloco só.

## Review Focus

1. **Nome ou motivo com `<script>`, `&` ou `"`** (nome do turista, motivo de recusa digitado pela equipe, nome do lead): deve aparecer escapado no HTML e literal no texto. Teste em Task 2 (`escapa HTML`) e em Task 4 (motivo de recusa com `<b>`).
2. **Detalhe com valor nulo ou vazio** (ponto de encontro `null`, roteiro sem nome no lead): a linha some do HTML e do texto, sem mostrar "null". Teste em Task 2 e em Task 3 (`meetingPoint: null`).
3. **Imagens bloqueadas no Gmail/Outlook:** o `alt="CAPI"` precisa ter estilo (cor terra, serifa, negrito) para o topo não ficar vazio. Teste em Task 2 (o `alt` e o `style` estão no `<img>`).
4. **E-mail interno do lead:** não pode ter Reply-To de suporte nem o bloco "Fale com o CAPI". Teste em Task 6.
5. **Link com `&` na query** (link de pagamento do Mercado Pago): o `href` precisa estar com `&amp;`, e o texto mantém a URL literal. Teste em Task 2 (`button.url` com `&`).

---

### Task 1: `replyTo` no cliente de e-mail

**Files:**

- Modify: `apps/api/src/shared/email.ts`
- Test: `apps/api/src/shared/email.test.ts`

**Interfaces:**

- Produces: `EmailMessage.replyTo?: string`. Brevo envia `replyTo: { email }`; o Resend recebe o objeto como está (o SDK v6 já usa `replyTo`).

- [ ] **Step 1: Write the failing test** em `describe('getResend com Brevo')`:

```ts
it('replyTo vira { email } no Brevo', async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ messageId: 'm3' }), { status: 201 }))
  await getResend()!.emails.send({
    from: 'CAPI <reservas@capiturismo.com.br>',
    to: 'ana@example.com',
    subject: 'S',
    html: '<p>oi</p>',
    replyTo: 'suportecapitur@gmail.com',
  })
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).replyTo).toEqual({
    email: 'suportecapitur@gmail.com',
  })
})
it('sem replyTo, o corpo do Brevo não tem a chave replyTo', async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ messageId: 'm4' }), { status: 201 }))
  await getResend()!.emails.send({ from: 'a@b.com', to: 'c@d.com', subject: 'S', text: 't' })
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty('replyTo')
})
```

- [ ] **Step 2: Rodar e ver falhar:** `pnpm --filter api exec vitest run src/shared/email.test.ts`. O esperado é o primeiro teste falhar (`replyTo` undefined).
- [ ] **Step 3: Implementar:** adicionar `replyTo?: string` em `EmailMessage`; no `brevoClient`, espalhar `...(message.replyTo ? { replyTo: { email: message.replyTo } } : {})` no JSON.
- [ ] **Step 4: Rodar e ver passar:** mesmo comando, tudo PASS (inclusive os testes antigos).

---

### Task 2: Moldura `renderEmail` + logo de e-mail

**Files:**

- Create: `apps/api/src/shared/email-layout.ts`
- Create: `apps/api/src/shared/email-layout.test.ts`
- Create: `apps/web/public/images/email/logo-email.png` (gerado a partir de `apps/web/public/images/logo.png`)

**Interfaces:**

- Produces:

```ts
export const SUPPORT_EMAIL = 'suportecapitur@gmail.com'
export type EmailTag = 'RESERVA' | 'CADASTRO' | 'AGÊNCIA' | 'CONTA' | 'NOVIDADES' | 'LEAD'
export type EmailDetail = [label: string, value: string | number | null | undefined]
export interface EmailContent {
  tag: EmailTag
  preheader: string // texto oculto exibido ao lado do assunto
  title: string // título em serifa
  intro: string // ex.: "Olá, Ana! Sua reserva está confirmada."
  details?: EmailDetail[] // pares com valor null/undefined/'' são omitidos
  code?: { label: string; value: string } // bloco de código grande (troca de e-mail)
  paragraphs?: string[]
  notice?: string // caixa de aviso ocre-clara
  button?: { label: string; url: string }
  reason: string // "Você recebeu este e-mail porque …"
  footerLink?: { label: string; url: string } // só o digest usa
  internal?: boolean // true = sem bloco de contato e sem replyTo
}
export interface RenderedEmail {
  html: string
  text: string
  replyTo?: string
}
export function escapeHtml(s: string): string
export function renderEmail(c: EmailContent): RenderedEmail
```

- A versão em **texto** tem este formato exato (linhas vazias entre os blocos; blocos ausentes não deixam linha):

```
{title}

{intro}

{label}: {value}            ← um por detalhe, sem linha vazia entre eles

{code.label}: {code.value}

{paragraph}                 ← um bloco por parágrafo

{notice}

{button.label}: {button.url}

— Equipe CAPI
Fale com o CAPI: suportecapitur@gmail.com (ou responda este e-mail)   ← omitido se internal
{footerLink.label}: {footerLink.url}                                   ← só se houver
{reason}
```

- [ ] **Step 1: Gerar o logo:** com Python/PIL, redimensionar `apps/web/public/images/logo.png` para 240px de largura (LANCZOS), mantendo RGBA, salvar com `optimize=True` em `apps/web/public/images/email/logo-email.png`. Verificar: arquivo com menos de 30 KB. Se passar disso, quantizar com `img.quantize(colors=128)` mantendo a transparência.

- [ ] **Step 2: Write the failing tests** em `email-layout.test.ts` (com `vi.stubEnv('WEB_URL','https://capiturismo.com.br')`):

```ts
const base: EmailContent = {
  tag: 'RESERVA',
  preheader: 'Sua reserva está garantida',
  title: 'Reserva confirmada',
  intro: 'Olá, Ana! Sua reserva está garantida.',
  reason: 'Você recebeu este e-mail porque fez uma reserva no CAPI.',
}
it('moldura tem logo com alt estilizado, etiqueta, título, tagline e site', () => {
  const { html } = renderEmail(base)
  expect(html).toMatch(/^<!DOCTYPE html>/)
  expect(html).toContain('src="https://capiturismo.com.br/images/email/logo-email.png"')
  expect(html).toMatch(/<img[^>]+alt="CAPI"[^>]+style="[^"]*Georgia/)
  expect(html).toContain('RESERVA')
  expect(html).toContain('Reserva confirmada')
  expect(html).toContain('caminho entre quem explora e quem opera')
  expect(html).toContain('capiturismo.com.br')
  expect(html).toContain('#3d2415') // rodapé terra
  expect(html).toContain('Sua reserva está garantida') // preheader
})
it('bloco de contato com mailto e replyTo de suporte', () => {
  const r = renderEmail(base)
  expect(r.html).toContain('Fale com o CAPI')
  expect(r.html).toContain('href="mailto:suportecapitur@gmail.com"')
  expect(r.html).toContain('ou responda este e-mail')
  expect(r.replyTo).toBe('suportecapitur@gmail.com')
  expect(r.text).toContain('Fale com o CAPI: suportecapitur@gmail.com (ou responda este e-mail)')
})
it('internal: sem contato e sem replyTo', () => {
  const r = renderEmail({ ...base, internal: true })
  expect(r.html).not.toContain('Fale com o CAPI')
  expect(r.text).not.toContain('Fale com o CAPI')
  expect(r.replyTo).toBeUndefined()
})
it('escapa HTML em todo campo dinâmico, texto fica literal', () => {
  const r = renderEmail({
    ...base,
    intro: 'Olá, <script>x</script> & "Ana"',
    details: [['Nome', '<b>J</b>']],
  })
  expect(r.html).not.toContain('<script>')
  expect(r.html).toContain('&lt;script&gt;x&lt;/script&gt; &amp; &quot;Ana&quot;')
  expect(r.html).toContain('&lt;b&gt;J&lt;/b&gt;')
  expect(r.text).toContain('Olá, <script>x</script> & "Ana"')
})
it('detalhes nulos ou vazios são omitidos', () => {
  const r = renderEmail({
    ...base,
    details: [
      ['Código', 'A1B2C3'],
      ['Ponto de encontro', null],
      ['X', ''],
    ],
  })
  expect(r.text).toContain('Código: A1B2C3')
  expect(r.text).not.toContain('Ponto de encontro')
  expect(r.html).not.toContain('Ponto de encontro')
  expect(r.html).not.toContain('null')
})
it('botão: href escapado, texto com URL literal', () => {
  const r = renderEmail({ ...base, button: { label: 'Pagar', url: 'https://mp.com/p?a=1&b=2' } })
  expect(r.html).toContain('href="https://mp.com/p?a=1&amp;b=2"')
  expect(r.html).toContain('#9a621c')
  expect(r.text).toContain('Pagar: https://mp.com/p?a=1&b=2')
})
it('texto segue o formato fixo e termina no motivo', () => {
  const r = renderEmail({
    ...base,
    details: [['Código', 'A1']],
    notice: 'Aviso',
    button: { label: 'Ver', url: 'https://x' },
  })
  expect(r.text).toBe(
    'Reserva confirmada\n\nOlá, Ana! Sua reserva está garantida.\n\nCódigo: A1\n\nAviso\n\nVer: https://x\n\n— Equipe CAPI\nFale com o CAPI: suportecapitur@gmail.com (ou responda este e-mail)\nVocê recebeu este e-mail porque fez uma reserva no CAPI.',
  )
})
it('code, paragraphs e footerLink aparecem nos dois formatos', () => {
  const r = renderEmail({
    ...base,
    code: { label: 'Seu código', value: '123456' },
    paragraphs: ['P1'],
    footerLink: { label: 'Ver minhas notificações', url: 'https://x/n' },
  })
  for (const s of ['123456', 'P1', 'Ver minhas notificações']) {
    expect(r.html).toContain(s)
    expect(r.text).toContain(s)
  }
  expect(r.html).toContain('href="https://x/n"')
})
```

- [ ] **Step 3: Rodar e ver falhar:** `pnpm --filter api exec vitest run src/shared/email-layout.test.ts`. O esperado é FAIL (módulo inexistente).
- [ ] **Step 4: Implementar `renderEmail` e `escapeHtml`** em `shared/email-layout.ts`, seguindo a estrutura do spec (seção "Desenho visual") e os valores das Global Constraints. `escapeHtml` troca `& < > " '`. O HTML é montado com template strings. O preheader vai num `<div style="display:none;max-height:0;overflow:hidden;opacity:0">`. Os detalhes viram uma tabela de duas colunas (rótulo `#7d7469` à esquerda, valor em negrito à direita, linha `#efebe6` entre eles). O botão é feito em tabela ("bulletproof"), com `<a>` de `display:inline-block`.
- [ ] **Step 5: Rodar e ver passar:** mesmo comando, PASS.

---

### Task 3: E-mails de reserva (8 envios)

**Files:**

- Modify (template + teste): `apps/api/src/modules/bookings/emails/booking-created-email.ts` (+`.test.ts`), `booking-guide-notification-email.ts`, `booking-confirmed-email.ts` (+`.test.ts`), `booking-cancelled-email.ts`, `booking-expired-email.ts` (+`.test.ts`)
- Create: `apps/api/src/modules/bookings/emails/booking-cancelled-email.test.ts`, `booking-guide-notification-email.test.ts`
- Modify (envio): `bookings/routes/create.route.ts:214-252`, `webhooks/webhooks.routes.ts:129-145`, `bookings/routes/admin.route.ts:34-48,186-196,333-345`, `bookings/routes/cancel.route.ts:90-104`, `bookings/cancel-future-slots.ts:77-93`, `bookings/expiry.job.ts:109-125`
- Modify (se quebrar): `bookings/expiry.job.test.ts`

**Interfaces:**

- Consumes: `renderEmail`, `RenderedEmail` (Task 2).
- Produces: cada função `xxxEmailText(params): string` é **renomeada** para `xxxEmail(params): RenderedEmail`, com os mesmos parâmetros: `bookingCreatedEmail`, `bookingGuideNotificationEmail`, `bookingConfirmedEmail`, `bookingCancelledEmail`, `bookingCancelledByOperatorEmail`, `bookingExpiredEmail`. As constantes de assunto não mudam.
- Nas rotas: `send({ from, to, subject, ...xxxEmail(p) })`. `sendCustomerEmail` passa a aceitar `mail: { subject: string } & RenderedEmail`.

Conteúdo de cada e-mail (tag sempre `RESERVA`; o `reason` é `Você recebeu este e-mail porque fez uma reserva no CAPI.` para o turista e `Você recebeu este e-mail porque é guia deste roteiro no CAPI.` para o guia). Os rótulos dos detalhes **mantêm os textos atuais**, para os testes existentes continuarem válidos:

| Função                     | title                   | details (rótulos)                                                | button                                         | notice/paragraphs                                                                                                                                                                                 |
| -------------------------- | ----------------------- | ---------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| bookingCreated             | Reserva recebida        | Código da reserva, Prazo para pagamento                          | Pagar com PIX → `paymentUrl` (omitir se vazio) | paragraphs: `Código PIX (copia e cola): {qrCode}`, `Caso precise cancelar sua reserva (até 24h antes da partida): {cancelUrl}`; notice: `Após o prazo, a reserva será cancelada automaticamente.` |
| bookingGuideNotification   | Nova reserva recebida   | Roteiro, Data, Cliente, Participantes, Código da reserva         | (nenhum)                                       | paragraphs: `O cliente já recebeu as instruções de pagamento via PIX.`                                                                                                                            |
| bookingConfirmed           | Reserva confirmada      | Código da reserva, Passeio, Guia, Data e hora, Ponto de encontro | (nenhum)                                       | intro varia com `manual`, mantendo as duas frases atuais                                                                                                                                          |
| bookingCancelled           | Cancelamento confirmado | Passeio, Data e hora                                             | (nenhum)                                       | paragraphs: frase atual de dúvidas                                                                                                                                                                |
| bookingCancelledByOperator | Reserva cancelada       | Passeio, Data e hora                                             | (nenhum)                                       | notice: frase de estorno ou PIX conforme `refunded`                                                                                                                                               |
| bookingExpired             | Reserva expirada        | Código da reserva, Passeio                                       | Fazer nova reserva → `${webUrl()}/${slug}`     | —                                                                                                                                                                                                 |

- [ ] **Step 1: Adaptar os testes existentes:** trocar `fooEmailText(p)` por `fooEmail(p).text`. As asserções de texto que dependiam de frases mantidas continuam iguais. Onde um teste checava uma frase que virou rótulo, usar o novo formato `Rótulo: valor`. Em cada arquivo, acrescentar:

```ts
it('html usa a moldura CAPI e traz os mesmos dados', () => {
  const r = fooEmail(params)
  expect(r.html).toContain('RESERVA')
  expect(r.html).toContain(/* nome do cliente e código de 6 chars do params */)
  expect(r.replyTo).toBe('suportecapitur@gmail.com')
})
```

Criar os testes novos `booking-cancelled-email.test.ts` (as duas funções; `refunded: true` contém "estornado", `false` contém "Nenhuma cobrança") e `booking-guide-notification-email.test.ts` (contém `Participantes: 3`). Em `booking-confirmed-email.test.ts`, incluir o caso `meetingPoint: null`: o texto e o HTML **não** contêm "Ponto de encontro".

- [ ] **Step 2: Rodar e ver falhar:** `pnpm --filter api exec vitest run src/modules/bookings/emails`. O esperado é FAIL (funções inexistentes).
- [ ] **Step 3: Reescrever os 6 templates** chamando `renderEmail` com a tabela acima. O código da reserva continua `bookingId.slice(-6).toUpperCase()`. As datas continuam `toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })`. Em `booking-created-email.ts`, trocar o `baseUrl` local por `webUrl()`.
- [ ] **Step 4: Atualizar os 6 pontos de envio** listados em Files para `...xxxEmail(p)` e ajustar `sendCustomerEmail`.
- [ ] **Step 5: Rodar e ver passar:** `pnpm --filter api exec vitest run src/modules/bookings src/modules/webhooks`, PASS. Se `expiry.job.test.ts` checar `text:` literal, trocar por `expect.objectContaining({ html: expect.stringContaining('RESERVA') })`.

---

### Task 4: Cadastro de guia e de agência (4 envios)

**Files:**

- Modify: `apps/api/src/modules/bookings/emails/guide-approved-email.ts` (+`.test.ts`), `guide-rejected-email.ts` (+`.test.ts`), `apps/api/src/modules/tenants/emails/approval-email.ts`, `rejection-email.ts`
- Create: `apps/api/src/modules/tenants/emails/approval-email.test.ts`, `rejection-email.test.ts`
- Modify (envio): `guide-signup/platform-guides.routes.ts:203-255`, `tenants/tenants.routes.ts:352-362,409-420`

**Interfaces:**

- Produces: `guideApprovedEmail`, `guideRejectedEmail`, `approvalEmail`, `rejectionEmail`, todas `(params) => RenderedEmail`, com os mesmos parâmetros das versões `...Text` atuais.

| Função        | tag      | title                       | details                    | button                                                      | reason                                                            |
| ------------- | -------- | --------------------------- | -------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------- |
| guideApproved | CADASTRO | Conta de guia aprovada      | —                          | Acessar meu painel → `${webUrl()}/${slug}/painel/dashboard` | `Você recebeu este e-mail porque se cadastrou como guia no CAPI.` |
| guideRejected | CADASTRO | Cadastro precisa de ajustes | Motivo → `reason`          | Corrigir meu cadastro → `${webUrl()}/guia/status`           | idem                                                              |
| approval      | AGÊNCIA  | Agência aprovada            | —                          | Acessar painel → `${webUrl()}/${slug}/admin`                | `Você recebeu este e-mail porque cadastrou sua agência no CAPI.`  |
| rejection     | AGÊNCIA  | Atualização do seu cadastro | Motivo → `rejectionReason` | —                                                           | idem                                                              |

- [ ] **Step 1: Write/adapt the failing tests:** trocar `...Text(p)` por `...(p).text` e criar os dois testes de agência. Incluir em `guide-rejected-email.test.ts`:

```ts
it('motivo digitado pela equipe é escapado no HTML', () => {
  const r = guideRejectedEmail({ guideName: 'Ana', reason: 'Foto <b>ilegível</b>' })
  expect(r.html).toContain('Foto &lt;b&gt;ilegível&lt;/b&gt;')
  expect(r.text).toContain('Motivo: Foto <b>ilegível</b>')
})
```

- [ ] **Step 2: Rodar e ver falhar:** `pnpm --filter api exec vitest run src/modules/bookings/emails/guide src/modules/tenants/emails`, FAIL.
- [ ] **Step 3: Reescrever os 4 templates** conforme a tabela.
- [ ] **Step 4: Atualizar os 4 envios** para `...xxxEmail(p)`.
- [ ] **Step 5: Rodar e ver passar:** `pnpm --filter api exec vitest run src/modules/bookings/emails src/modules/tenants src/modules/guide-signup`, PASS.

---

### Task 5: Conta e senha (3 envios hoje escritos dentro das rotas)

**Files:**

- Create: `apps/api/src/modules/auth/emails/password-reset-email.ts` (+`.test.ts`)
- Create: `apps/api/src/modules/account/emails/email-change-code-email.ts`, `email-changed-email.ts` (+ um `.test.ts` para cada)
- Modify: `auth/routes/request-password-reset.ts:83-97`, `account/account.routes.ts:210-222,312-322`
- Modify (se quebrar): `account/account.routes.test.ts`

**Interfaces:**

- Produces:
  - `passwordResetEmail({ name: string; resetLink: string }): RenderedEmail`
  - `emailChangeCodeEmail({ code: string }): RenderedEmail`
  - `emailChangedEmail(): RenderedEmail`

| Função          | tag   | title                     | conteúdo                                                                                                                                                                                                           | reason                                                                                     |
| --------------- | ----- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| passwordReset   | CONTA | Redefinição de senha      | intro `Olá, {name}! Recebemos uma solicitação para redefinir a senha da sua conta.`; button `Redefinir senha` → `resetLink`; notice `O link vale por 1 hora. Se você não pediu a redefinição, ignore este e-mail.` | `Você recebeu este e-mail porque alguém pediu para redefinir a senha da sua conta CAPI.`   |
| emailChangeCode | CONTA | Confirme seu novo e-mail  | intro: frase atual; `code: { label: 'Seu código', value: code }`; notice `O código vale por 15 minutos. Se você não fez essa solicitação, ignore este e-mail.`                                                     | `Você recebeu este e-mail porque este endereço foi informado para acessar uma conta CAPI.` |
| emailChanged    | CONTA | E-mail de acesso alterado | intro: as duas frases atuais; notice: `Se você não reconhece essa alteração, fale com o suporte imediatamente.`                                                                                                    | `Você recebeu este e-mail porque este era o e-mail de acesso da sua conta CAPI.`           |

- [ ] **Step 1: Write the failing tests:** um por arquivo, com o mínimo. Por exemplo, `passwordResetEmail({ name: 'Ana', resetLink: 'https://capiturismo.com.br/reset-password?token=abc' })`: o HTML contém `href="https://capiturismo.com.br/reset-password?token=abc"` e `CONTA`, e o texto contém `Redefinir senha: https://...`. `emailChangeCodeEmail({ code: '042137' })`: HTML e texto contêm `042137`.
- [ ] **Step 2: Rodar e ver falhar:** `pnpm --filter api exec vitest run src/modules/auth/emails src/modules/account/emails`, FAIL.
- [ ] **Step 3: Implementar os 3 templates.**
- [ ] **Step 4: Trocar o `html:` inline das rotas** por `...xxxEmail(p)`. O cálculo do `resetLink` na rota não muda.
- [ ] **Step 5: Rodar e ver passar:** `pnpm --filter api exec vitest run src/modules/auth src/modules/account`, PASS. Se `account.routes.test.ts` checar o HTML antigo, ajustar a asserção para o código aparecer no `html`.

---

### Task 6: Resumo de novidades e lead interno (2 envios)

**Files:**

- Modify: `apps/api/src/modules/notifications/emails/digest-email.ts`
- Create: `apps/api/src/modules/notifications/emails/digest-email.test.ts`
- Modify: `notifications/digest.job.ts:58-68`
- Create: `apps/api/src/modules/leads/emails/lead-email.ts` (+`.test.ts`)
- Modify: `leads/lead-notify.ts` (remover o `esc` local e o HTML inline)

**Interfaces:**

- Produces:
  - `digestEmail({ name, items, link, linkLabel? }): RenderedEmail` (mesmos parâmetros de `digestEmailText`; `digestSubject` não muda)
  - `leadEmail(lead: { name: string; whatsapp: string; destinationTitle: string; packageName?: string | null; travelMonth?: string | null; utmSource?: string | null; utmMedium?: string | null; utmCampaign?: string | null; utmContent?: string | null; utmTerm?: string | null }): RenderedEmail`

- **digest:** tag `NOVIDADES`, title `Você tem novidades`, intro `Olá, {name}! Você tem novidades não lidas na CAPI:`. Cada item vira um detalhe `[item.title, item.body + (count>1 ? ' (Nx)' : '')]`. Button `Ver novidades` → `link`. `footerLink: { label: 'Ver minhas notificações', url: link }`. Reason: `Você recebeu este e-mail porque tem notificações não lidas no CAPI.`
- **lead:** tag `LEAD`, title `Novo lead`, intro `{name} pediu contato sobre {destinationTitle}.`. Details nesta ordem: Nome, WhatsApp, Destino, Roteiro, Mês da viagem, utm_source, utm_medium, utm_campaign, utm_content, utm_term. `internal: true`. Reason: `Aviso interno do CAPI.`

- [ ] **Step 1: Write the failing tests:**

```ts
it('lead interno: sem contato, sem replyTo, nome escapado', () => {
  const r = leadEmail({
    name: '<i>Zé</i>',
    whatsapp: '86999990000',
    destinationTitle: 'Serra da Capivara',
    utmSource: null,
  })
  expect(r.replyTo).toBeUndefined()
  expect(r.html).not.toContain('Fale com o CAPI')
  expect(r.html).toContain('&lt;i&gt;Zé&lt;/i&gt;')
  expect(r.text).not.toContain('utm_source')
})
it('digest: itens, contagem e link de notificações', () => {
  const r = digestEmail({
    name: 'Ana',
    items: [{ title: 'Nova reserva', body: 'Pedra Furada', count: 2 }],
    link: 'https://capiturismo.com.br/pendencias',
  })
  expect(r.text).toContain('Nova reserva: Pedra Furada (2x)')
  expect(r.html).toContain('Ver minhas notificações')
  expect(r.html).toContain('NOVIDADES')
})
```

- [ ] **Step 2: Rodar e ver falhar:** `pnpm --filter api exec vitest run src/modules/notifications src/modules/leads`, FAIL.
- [ ] **Step 3: Implementar `digestEmail` e `leadEmail`.**
- [ ] **Step 4: Atualizar `digest.job.ts`** (`...digestEmail(...)` no lugar de `text: digestEmailText(...)`) e **`lead-notify.ts`** (`...leadEmail(lead)`).
- [ ] **Step 5: Rodar e ver passar:** mesmo comando, PASS.

---

### Task 7: Prévia local e verificação final

**Files:**

- Create: `apps/api/scripts/preview-emails.ts`
- Modify: `apps/api/package.json` (script `"emails:preview": "tsx scripts/preview-emails.ts"`)
- Modify: `.gitignore` (raiz): adicionar `apps/api/.email-preview/`

**Interfaces:**

- Consumes: todas as funções `xxxEmail` das Tasks 3 a 6.

- [ ] **Step 1: Escrever o script:** com `WEB_URL` padrão `https://capiturismo.com.br`, chamar cada uma das 16 funções com dados de exemplo realistas (Ana, Pedra Furada, Serra da Capivara) e gravar `apps/api/.email-preview/NN-nome.html`, mais um `index.html` com links para todas.
- [ ] **Step 2: Rodar:** `pnpm --filter api emails:preview`. O esperado são 16 arquivos e um `index.html` na pasta.
- [ ] **Step 3: Verificação completa:** `pnpm --filter api test`, `pnpm --filter api typecheck` e `pnpm --filter api lint`. Esperado: testes todos PASS, typecheck sem erros e lint sem erros novos.
- [ ] **Step 4: Confirmar que não sobrou nada:** `grep -rn "EmailText\b\|html: \`" apps/api/src --include=*.ts`não deve achar nenhuma função`...EmailText`nem HTML inline de e-mail fora de`email-layout.ts`.
- [ ] **Step 5: Entregar ao dono:** listar os arquivos alterados, o caminho do `index.html` da prévia e o lembrete de deploy (o web com `logo-email.png` sobe antes ou junto da API). Sem commit.
