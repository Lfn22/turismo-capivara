# Grupo 6c — Modo "em breve" (reservas e cadastro de parceiros)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Continuar anunciando os roteiros sem que a CAPI receba dinheiro nem cadastre guias e operadoras, até a estrutura fiscal e jurídica ficar pronta; ligar e desligar por variável de ambiente.

**Architecture:** Uma variável por serviço: `EM_BREVE=true` na API (recusa criar reserva, repagar, cadastrar guia e cadastrar operadora) e `NEXT_PUBLIC_EM_BREVE=true` no site (troca o seletor de datas e as telas de cadastro de parceiro por avisos "em breve"). O cadastro de turista e o formulário de interesse (Lead) continuam abertos.

**Tech Stack:** Fastify 5, Vitest (API); Next.js 16, React 19, Vitest + Testing Library (site).

**Spec:** decisão do dono em 2026-12-05 nesta sessão: "os dois" (reservas/pagamento e cadastro de guias/operadoras) ficam em breve; controle por variável na Railway, com a API também recusando.

## Global Constraints

- **Sem commits:** o dono testa e commita.
- Sem acesso a banco (o `.env` aponta para produção); sem chamadas externas.
- Variável desligada (ausente ou diferente de `'true'`) = comportamento atual, sem nenhuma mudança visível.
- Textos exatos:
  - API, reservas e repagamento: `Reservas em breve`
  - API, cadastro de guia e de operadora: `Cadastro de guias e operadoras em breve`
  - Site, aviso de reserva: título `Reservas em breve`, descrição `Estamos abrindo as reservas. Deixe seu contato e avisamos quando abrir.`
  - Site, título do formulário de interesse no roteiro: `Reservas em breve — me avise`
  - Site, telas de cadastro de parceiro: título `Cadastro de guias e operadoras em breve`, descrição `Estamos preparando a abertura. Quer ser avisado? Escreva para suportecapitur@gmail.com.`, botão `Escrever para a CAPI` com `mailto:suportecapitur@gmail.com`
- Mobile-first (`100dvh`, sem largura fixa); manter o design: usar `EmptyState`, `Button` e `LeadForm` existentes, sem fonte, ícone ou seção nova.
- Mensagens em português.

## Review Focus

1. Variável desligada: todas as telas e rotas idênticas ao comportamento atual (testes de regressão com a variável ausente).
2. Turista com reserva já paga: cancelar, ver viagem e confirmar continuam funcionando (só criar e repagar são bloqueados).
3. Webhook do Mercado Pago continua aceito com a variável ligada (pagamentos antigos ainda chegam).
4. Cadastro de turista (`/cadastro`) e login de guia/operadora já cadastrados continuam funcionando.
5. Link direto para `/[slug]/reservar?...` com a variável ligada mostra o aviso, não o formulário.

---

### Task 1: API recusa reserva, repagamento e cadastro de parceiros

**Files:**

- Create: `apps/api/src/shared/utils/em-breve.ts`
- Test: `apps/api/src/shared/utils/em-breve.test.ts`
- Modify: `apps/api/src/shared/env.ts` (`EM_BREVE: z.enum(['true', 'false']).optional()`), `apps/api/.env.example` (`EM_BREVE=false`, com comentário)
- Modify: `apps/api/src/modules/bookings/routes/create.route.ts` (`POST /tenants/:slug/bookings`), `apps/api/src/modules/bookings/routes/repay.route.ts` (`POST /tenants/:slug/bookings/repay`), `apps/api/src/modules/guide-signup/guide-signup.routes.ts` (`POST /auth/register-guide`), `apps/api/src/modules/tenants/tenants.routes.ts` (`POST /tenants/signup`)
- Test: `apps/api/src/__tests__/bookings-create.test.ts`, `apps/api/src/__tests__/self-service.test.ts` (repay), `apps/api/src/modules/guide-signup/__tests__/guide-signup.routes.test.ts`, `apps/api/src/modules/tenants/__tests__/signup.test.ts`

**Interfaces:**

- Produces: `isEmBreve(): boolean` (lê `process.env.EM_BREVE === 'true'` a cada chamada) e `emBreve(message: string)`: um `preHandler` do Fastify que, com a variável ligada, responde `reply.status(503).send({ message })` e não segue para o handler. Responder direto (sem lançar erro) mantém o aviso fora do Sentry.

- [ ] **Step 1: Testes que falham:**
  - `em-breve.test.ts`: `isEmBreve()` é `false` sem a variável, com `'false'` e com `'1'`; `true` com `'true'`.
  - Em cada um dos quatro arquivos de rota: com `process.env.EM_BREVE = 'true'`, a rota responde 503 com a mensagem exata e não chama Prisma nem Mercado Pago (o mock de criação/pagamento não é chamado). Restaurar a variável no `afterEach`.
  - Os testes existentes dessas rotas continuam passando sem a variável.
- [ ] **Step 2:** Rodar e ver as falhas.
- [ ] **Step 3:** Implementar e acrescentar `preHandler: [emBreve('<mensagem>')]` nas quatro rotas, antes dos `preHandler` já existentes.
- [ ] **Step 4:** Rodar os arquivos tocados: PASS. `pnpm typecheck` e `pnpm lint` na API.

---

### Task 2: Site troca a reserva por aviso "em breve"

**Files:**

- Create: `apps/web/src/lib/em-breve.ts` (`export const EM_BREVE = process.env.NEXT_PUBLIC_EM_BREVE === 'true'`)
- Modify: `apps/web/app/[slug]/(public)/roteiros/[packageId]/page.tsx:365-390`
- Modify: `apps/web/app/[slug]/(public)/guias/[guideId]/page.tsx:207`, `apps/web/app/destinos/[destination-slug]/guias/[guide-id]/page.tsx:287`
- Modify: `apps/web/app/[slug]/(public)/reservar/page.tsx`
- Test: testes ao lado das páginas (seguir os `*.test.tsx` já existentes nessas pastas; criar onde não houver), mockando `@/src/lib/em-breve`

Regras com `EM_BREVE` ligado:

- Página do roteiro: no lugar do `SlotPicker`, `LeadForm` com `heading="Reservas em breve — me avise"` quando houver `destinationSlug`; sem destino, `EmptyState` com o título e a descrição exatos. A `note` "Pagamento seguro via PIX" e o `BookingBar` somem.
- Páginas de guia: no lugar de cada `SlotPicker`, `EmptyState compact` com o título e a descrição exatos.
- `/reservar`: no lugar do formulário, `EmptyState` com o título e a descrição exatos e um `Button` "Voltar" para a página anterior (mesmo padrão de voltar já usado na página).

- [ ] **Step 1: Testes que falham:** com `EM_BREVE` mockado `true`: a página do roteiro com horários abertos mostra "Reservas em breve — me avise" e não mostra o seletor de datas nem "Pagamento seguro via PIX"; `/reservar` mostra "Reservas em breve" e não o formulário. Com `false`: comportamento atual (o seletor aparece).
- [ ] **Step 2:** Rodar e ver as falhas.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar os testes tocados: PASS. `pnpm typecheck` e `pnpm lint` no site.

---

### Task 3: Site troca o cadastro de guia e de operadora por aviso "em breve"

**Files:**

- Modify: `apps/web/app/cadastro/guia/page.tsx`, `apps/web/app/onboarding/page.tsx`
- Test: testes ao lado das páginas (criar se não houver), mockando `@/src/lib/em-breve`

**Interfaces:**

- Consumes: `EM_BREVE` de `apps/web/src/lib/em-breve.ts` (Task 2).

Com `EM_BREVE` ligado, as duas páginas mostram só um `EmptyState` com o título e a descrição exatos e um `Button` "Escrever para a CAPI" (`mailto:suportecapitur@gmail.com`), dentro do mesmo layout da página (`PublicLayout` ou o que a página já usa), centralizado com `min-h-dvh`. Os formulários não são montados. `/cadastro` (turista) e `/login` não mudam.

- [ ] **Step 1: Testes que falham:** com `true`, cada página mostra o título exato e o link `mailto:` e não mostra campos do formulário (ex.: CPF, CNPJ); com `false`, o formulário aparece.
- [ ] **Step 2:** Rodar e ver as falhas.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar: PASS. `pnpm typecheck` e `pnpm lint` no site.

---

## Fechamento

- [ ] Suítes completas da API e do site; typecheck e lint.
- [ ] Revisão final.

## Ações do dono

1. Railway, serviço da API: `EM_BREVE=true`.
2. Railway, serviço do site: `NEXT_PUBLIC_EM_BREVE=true` (é lida no build; a Railway refaz o deploy ao mudar a variável).
3. Para reabrir: apagar as duas variáveis ou pôr `false`.
