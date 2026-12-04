# Grupo 3 — Guia e operadora: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O guia autônomo consegue receber reservas, operadora não aprovada não publica nem aparece para o turista, `/minha-conta` sem sessão leva ao login certo e o painel de disponibilidade mostra o horário noturno no dia em que ele acontece.

**Architecture:** Quatro correções isoladas no lugar onde o defeito está (itens G3-01 a G3-04 do spec), cada uma com o teste que reproduz o defeito antes do fix. Duas na API (uma delas com migration de dados), duas no web. Nenhuma camada nova: o filtro de operadora aprovada entra como mais uma constante em `package-visibility.ts`, ao lado de `destinationNotArchived`.

**Tech Stack:** Fastify 5, Prisma 7, Vitest com Prisma mockado (API); Next.js 16, React 19, Vitest + Testing Library (web).

**Spec:** `docs/superpowers/specs/2026-12-01-prontidao-producao-design.md` (seção 7, Grupo 3)

## Global Constraints

- Um item do spec por task; não "melhorar" código vizinho.
- Teste que reproduz o defeito primeiro, visto falhar, depois o fix.
- **Não commitar** (nem `git add`, `stash`, `checkout`, `restore`). Ao fim do grupo, parar: o dono testa e commita. As mensagens sugeridas estão no fim de cada task.
- **A ordem das tasks 1 e 2 é obrigatória:** a Task 1 entra antes da Task 2, senão os roteiros de guias autônomos somem da busca.
- Mensagens de erro em português. Nome na UI é "CAPI". IDs são CUID.
- Zod em toda rota; `prisma.$transaction` em operação de reserva.
- Não mexer em design visual: fontes, ícones, layout e seções ficam como estão.
- Nenhuma chamada real ao Mercado Pago em teste.
- **Banco:** o `DATABASE_URL` de `apps/api/.env` não é banco de teste. Nenhum comando deste plano roda `prisma migrate` ou SQL contra ele. A migration da Task 1 só é exercitada em `turismo_test` (127.0.0.1:5432, contêiner `turismo_postgres`). Não tocar contêineres Postgres de outros projetos.
- O `pnpm` não está no PATH. Comandos: `cd apps/api && corepack pnpm exec vitest run <arquivo>` e `cd apps/web && corepack pnpm exec vitest run <arquivo>`.
- O lint geral do web já falha (25 erros, tratado no grupo 6). No web, rodar o ESLint só nos arquivos tocados.

## Review Focus

Condições que o spec implica e que nenhum teste pedido por ele cobre. Cada uma tem o teste na task dona do código.

1. **O tenant `independente` já existe no banco como PENDING.** O código novo só vale para tenant criado do zero; o que já existe depende da migration. Verificação na Task 1, Step 5.
2. **Guia de operadora não aprovada pede publicação.** O pedido de aprovação não pode nem ser criado: 403 antes de `requestApproval`. Teste na Task 2.
3. **Roteiro que já estava publicado quando a operadora ainda é PENDING ou REJECTED.** Some da busca, da lista da operadora, da página do roteiro e da lista do destino; não só da busca. Testes na Task 2.
4. **`/minha-conta/viagens?aba=passadas` sem sessão.** O `callbackUrl` preserva caminho e query, e quem tem sessão passa direto. Testes na Task 3.
5. **Horário exatamente às 21h de São Paulo** (meia-noite em UTC) e **horário à 00h30 de São Paulo**: cada um no seu dia. Testes na Task 4.

---

### Task 1: Tenant `independente` nasce aprovado e o existente é aprovado (G3-01)

**Files:**

- Modify: `apps/api/src/modules/guide-signup/guide-signup.routes.ts:145-149`
- Create: `apps/api/prisma/migrations/20261204000000_approve_independente_tenant/migration.sql`
- Test: `apps/api/src/modules/guide-signup/__tests__/guide-signup.routes.test.ts` (teste existente `'cria o tenant independente quando não existe'`, linha 128)

- [ ] **Step 1: Teste que falha.** No teste existente `'cria o tenant independente quando não existe'`, trocar a asserção do `create` por:

```ts
expect(db.tenant.create).toHaveBeenCalledWith({
  data: {
    slug: 'independente',
    name: 'Guias Independentes',
    type: 'AGENCIA',
    approvalStatus: 'APPROVED',
  },
})
```

- [ ] **Step 2: Ver falhar.** `cd apps/api && corepack pnpm exec vitest run src/modules/guide-signup/__tests__/guide-signup.routes.test.ts` → falha nesse teste (falta `approvalStatus`).

- [ ] **Step 3: Fix.** Acrescentar `approvalStatus: 'APPROVED'` ao `data` do `prisma.tenant.create` do tenant `independente`. Nada mais muda na rota.

- [ ] **Step 4: Migration de dados.** Criar `migration.sql` com exatamente:

```sql
-- Data migration (G3-01): o tenant de sistema dos guias autônomos foi criado com o padrão PENDING,
-- e a reserva exige tenant APPROVED. Sem efeito se já estiver aprovado ou se não existir.
UPDATE "Tenant"
SET "approvalStatus" = 'APPROVED'
WHERE "slug" = 'independente'
  AND "approvalStatus" <> 'APPROVED';
```

Não rodar `prisma migrate dev`: o arquivo é escrito à mão e o schema não muda.

- [ ] **Step 5: Verificar a migration em `turismo_test`.** Com o contêiner `turismo_postgres` de pé:
  1. `corepack pnpm -C apps/api run test:integration` → 4 de 4 (o setup roda `prisma migrate deploy`, que aplica a migration nova sem erro).
  2. Inserir um tenant `independente` PENDING em `turismo_test` por `docker exec turismo_postgres psql -U turismo -d turismo_test` (colunas obrigatórias conforme o model `Tenant` em `prisma/schema.prisma`), executar o `UPDATE` do arquivo e conferir com `SELECT "approvalStatus" FROM "Tenant" WHERE slug = 'independente'` → `APPROVED`. Executar o `UPDATE` de novo → `UPDATE 0`. Apagar a linha inserida.

- [ ] **Step 6: Suíte.** `cd apps/api && corepack pnpm exec vitest run src/modules/guide-signup` → tudo verde; `corepack pnpm -C apps/api run typecheck` → sem erros.

- [ ] **Step 7: Parar (sem commit).** Mensagem sugerida: `fix(api): tenant dos guias autônomos nasce aprovado e o existente é aprovado por migration`

---

### Task 2: Operadora não aprovada não publica nem aparece (G3-02)

**Files:**

- Modify: `apps/api/src/modules/packages/package-visibility.ts` (nova constante)
- Modify: `apps/api/src/modules/packages/routes/crud.route.ts` (handler de `POST /tenants/:slug/packages/:id/publish`, ~linha 372)
- Modify: `apps/api/src/modules/packages/routes/search.route.ts:156`
- Modify: `apps/api/src/modules/packages/routes/public.route.ts:123,210,251`
- Modify: `apps/api/src/modules/destinations/routes/public.route.ts:286` (`GET /destinations/:slug/packages`)
- Test: `apps/api/src/modules/packages/__tests__/package-visibility.test.ts`
- Test: `apps/api/src/modules/packages/packages.edit.routes.test.ts` (bloco `publish / unpublish / restore`, linha 266)

**Interfaces:**

- Consumes: Task 1 concluída (o tenant `independente` é APPROVED).
- Produces: em `package-visibility.ts`,

```ts
/** Roteiro de operadora ainda não aprovada (ou rejeitada) não aparece para o turista. */
export const tenantApproved: Prisma.TourPackageWhereInput = {
  tenant: { approvalStatus: 'APPROVED' },
}
```

Regra de publicação, na ordem do handler:

| Situação                                               | Resposta                                                                                            |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| roteiro já publicado                                   | 200, como hoje (não revalida a operadora)                                                           |
| operadora com `approvalStatus` diferente de `APPROVED` | 403 `'Operadora ainda não aprovada para publicar roteiros'`, sem `update` e sem pedido de aprovação |
| demais casos                                           | como hoje (guia não verificado → 403; guia → pedido; admin → publica)                               |

- [ ] **Step 1: Testes que falham — visibilidade.** Em `package-visibility.test.ts`, seguindo o padrão dos testes de `destinationNotArchived` que já estão no arquivo (mesmos mocks e mesma forma de inspecionar o `where`), um teste por rota:

| Rota                                                                                        | Chamada inspecionada    | Asserção                                                                          |
| ------------------------------------------------------------------------------------------- | ----------------------- | --------------------------------------------------------------------------------- |
| `GET /packages/search`                                                                      | `tourPackage.findMany`  | o `where.AND` contém `tenantApproved`                                             |
| `GET /tenants/:slug/packages`                                                               | `tourPackage.findMany`  | o `where.AND` contém `tenantApproved`                                             |
| `GET /tenants/:slug/packages/:id`                                                           | `tourPackage.findFirst` | o `where.AND` contém `tenantApproved`                                             |
| terceira consulta de `public.route.ts` (linha ~246, `findFirst` com `select: { id: true }`) | `tourPackage.findFirst` | o `where.AND` contém `tenantApproved`                                             |
| `GET /destinations/:slug/packages`                                                          | `tourPackage.findMany`  | `where.tenant` é `{ destinationId: <id do destino>, approvalStatus: 'APPROVED' }` |

Nomes: `'<rota>: só roteiro de operadora aprovada'`, em um `describe('roteiros de operadora não aprovada ficam fora do público')` novo. Para as quatro primeiras, repetir o helper do arquivo (linha 46) com `tenantApproved`: `JSON.stringify(where).includes(JSON.stringify(tenantApproved))`. A rota de destino tem asserção direta sobre `where.tenant`; se o arquivo não registrar as rotas de destino no app de teste, esse teste vai no arquivo de teste das rotas públicas de destino.

- [ ] **Step 2: Testes que falham — publicar.** Em `packages.edit.routes.test.ts`, no bloco `publish / unpublish / restore`:

```ts
it('publish em operadora não aprovada → 403 sem update nem pedido', async () => {
  db.tenant.findUnique.mockResolvedValue({ ...tenant, approvalStatus: 'PENDING' })
  db.tourPackage.findFirst.mockResolvedValue({ ...pkg, publishedAt: null })
  const res = await app.inject({
    method: 'POST',
    url: '/tenants/agencia-a/packages/p1/publish',
    headers: adminHeaders,
  })
  expect(res.statusCode).toBe(403)
  expect(res.json().message).toBe('Operadora ainda não aprovada para publicar roteiros')
  expect(db.tourPackage.update).not.toHaveBeenCalled()
})
```

O mock de `packageChangeRequest` do arquivo só tem `findFirst`; no teste do guia, a prova de que nenhum pedido foi criado é o 403 com essa mensagem somado a `db.packageChangeRequest.findFirst` não ter sido chamado (é a primeira coisa que `requestApproval` faz; conferir na função).

Um segundo teste igual com o token de guia verificado do arquivo (`'publish por guia de operadora não aprovada → 403 sem pedido'`) e um terceiro com `approvalStatus: 'REJECTED'`. Usar os nomes reais de fixture do arquivo (`tenant`, `pkg`, headers); onde o fixture de tenant não tiver `approvalStatus`, acrescentar `approvalStatus: 'APPROVED'` a ele para os testes existentes continuarem passando.

- [ ] **Step 3: Ver falhar.** `cd apps/api && corepack pnpm exec vitest run src/modules/packages/__tests__/package-visibility.test.ts src/modules/packages/packages.edit.routes.test.ts` → falham só os testes novos.

- [ ] **Step 4: Fix — visibilidade.** Exportar `tenantApproved` e acrescentá-lo ao `AND` que já carrega `destinationNotArchived` nas quatro consultas de `search.route.ts` e `public.route.ts`. Em `destinations/routes/public.route.ts:286`, acrescentar `approvalStatus: 'APPROVED'` ao filtro `tenant` que já existe.

- [ ] **Step 5: Fix — publicar.** No handler de `publish`, logo depois do retorno antecipado de `pkg.publishedAt` e antes de `isUnverifiedGuide`: ler `prisma.tenant.findUnique({ where: { slug: params!.slug }, select: { approvalStatus: true } })` e lançar `new AppError('Operadora ainda não aprovada para publicar roteiros', 403)` quando não for `'APPROVED'`. `loadEditablePackage` não muda.

- [ ] **Step 6: Suíte.** `cd apps/api && corepack pnpm exec vitest run` → tudo verde (hoje 1022); `corepack pnpm -C apps/api run typecheck` e `corepack pnpm -C apps/api run lint` → 0 erros.

- [ ] **Step 7: Parar (sem commit).** Mensagem sugerida: `fix(api): operadora não aprovada não publica e não aparece nas listagens públicas`

---

### Task 3: `/minha-conta` sem sessão vai para `/login` (G3-03)

**Files:**

- Modify: `apps/web/middleware.ts:123-135`
- Test: `apps/web/src/__tests__/middleware.test.ts` (criar; o `vitest.config.ts` só inclui `src/**` e `app/**`)

- [ ] **Step 1: Testes que falham.** Arquivo novo, com `// @vitest-environment node` na primeira linha, `vi.mock('next-auth/jwt', ...)` (`decode` e `encode` como `vi.fn()`) e `vi.mock('@/src/lib/api-token', ...)` (`ensureFreshApiToken` como `vi.fn()`). Requisição sem cookie: `middleware(new NextRequest('http://localhost:3000' + path))`; a asserção lê `new URL(res.headers.get('location')!)`.

| Teste                                                      | Caminho                             | `pathname + search` esperado do redirect                           |
| ---------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------ |
| `'/minha-conta sem sessão → /login'`                       | `/minha-conta`                      | `/login?callbackUrl=%2Fminha-conta`                                |
| `'/minha-conta/viagens sem sessão → /login'`               | `/minha-conta/viagens`              | `/login?callbackUrl=%2Fminha-conta%2Fviagens`                      |
| `'preserva a query no callbackUrl'`                        | `/minha-conta/viagens?aba=passadas` | `/login?callbackUrl=%2Fminha-conta%2Fviagens%3Faba%3Dpassadas`     |
| `'painel da operadora continua indo para o login do slug'` | `/serra-viva/painel/dashboard`      | `/serra-viva/login?callbackUrl=%2Fserra-viva%2Fpainel%2Fdashboard` |
| `'/guia continua indo para /login'`                        | `/guia`                             | `/login?callbackUrl=%2Fguia`                                       |

Em todos, `host` do redirect é `localhost:3000` (o defeito de `//login` troca o host).

Com sessão: `'/minha-conta com sessão de CLIENTE passa direto'` — requisição com o cookie `next-auth.session-token=x`, `decode` resolvendo `{ role: 'CLIENTE' }` e `ensureFreshApiToken` resolvendo `{ status: 'ok', token }`; `res.headers.get('location')` é `null`.

- [ ] **Step 2: Ver falhar.** `cd apps/web && corepack pnpm exec vitest run src/__tests__/middleware.test.ts` → falham os três primeiros; os de regressão passam.

- [ ] **Step 3: Fix.** No ramo `if (!token)`: acrescentar `pathname === '/minha-conta'` e `pathname.startsWith('/minha-conta/')` à condição que redireciona para `/login?callbackUrl=`, e acrescentar `!slug` à mesma condição, para que slug vazio nunca gere `//login`. Os redirects de `error=forbidden` não mudam.

- [ ] **Step 4: Ver passar e suíte.** Mesmo comando → 6 de 6. `cd apps/web && corepack pnpm exec vitest run` → tudo verde (hoje 286, mais os novos); `corepack pnpm -C apps/web run typecheck`; `cd apps/web && corepack pnpm exec eslint middleware.ts src/__tests__/middleware.test.ts` → 0 erros.

- [ ] **Step 5: Parar (sem commit).** Mensagem sugerida: `fix(web): /minha-conta sem sessão redireciona para /login`

---

### Task 4: Painel de disponibilidade agrupa pela data de São Paulo (G3-04)

**Files:**

- Modify: `apps/web/app/[slug]/(painel)/painel/disponibilidade/page.tsx:158,166,315,318`
- Test: `apps/web/app/[slug]/(painel)/painel/disponibilidade/page.test.tsx`

**Interfaces:**

- Produces: função local em `page.tsx`, ao lado de `toLocalDateStr`:

```ts
/** Dia do horário em São Paulo (YYYY-MM-DD), não o prefixo do ISO em UTC. */
function slotDayKey(iso: string): string
```

Implementação: `new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })`.

- [ ] **Step 1: Testes que falham.** No `describe` existente, usando `stubApi` e `renderPage` do arquivo. Datas fixas em 2030 para não depender do dia de hoje nem do fuso da máquina (o CI roda em UTC). A lista por dia renderiza uma `<section aria-label={dayLabel(date)}>` por dia.

```ts
const slotAt = (id: string, startsAt: string) => ({
  id,
  packageId: 'p1',
  startsAt,
  maxGuides: 1,
  booked: 0,
  status: 'OPEN',
})

it('horário das 22h de São Paulo aparece no próprio dia, não no seguinte', async () => {
  stubApi([slotAt('s1', '2030-01-11T01:00:00.000Z')]) // 22h de 10/01 em São Paulo
  await renderPage()
  await waitFor(() => expect(screen.getByRole('region', { name: /10 de janeiro/ })).toBeTruthy())
  expect(screen.queryByRole('region', { name: /11 de janeiro/ })).toBeNull()
})

it('horário das 21h em ponto (meia-noite UTC) fica no dia de São Paulo', async () => {
  stubApi([slotAt('s1', '2030-01-11T00:00:00.000Z')])
  // mesma asserção: região "10 de janeiro", sem "11 de janeiro"
})

it('horários das 9h e das 22h do mesmo dia ficam no mesmo grupo', async () => {
  stubApi([slotAt('s1', '2030-01-10T12:00:00.000Z'), slotAt('s2', '2030-01-11T01:00:00.000Z')])
  // uma única região "10 de janeiro"; nenhuma "11 de janeiro"
})

it('horário à 00h30 de São Paulo fica no dia em que começa', async () => {
  stubApi([slotAt('s1', '2030-01-11T03:30:00.000Z')])
  // região "11 de janeiro"; nenhuma "10 de janeiro"
})
```

- [ ] **Step 2: Ver falhar.** `cd apps/web && corepack pnpm exec vitest run "app/[slug]/(painel)/painel/disponibilidade/page.test.tsx"` → falham os três primeiros; o da 00h30 passa (regressão).

- [ ] **Step 3: Fix.** Criar `slotDayKey` e usá-la nos quatro pontos: `s.startsAt.startsWith(dateStr)` vira `slotDayKey(s.startsAt) === dateStr` (linhas 158 e 166) e `s.startsAt.slice(0, 10)` vira `slotDayKey(s.startsAt)` (linhas 315 e 318). `toLocalDateStr`, `formatTime`, `todayKey` e a criação do horário não mudam.

- [ ] **Step 4: Ver passar e suíte.** Mesmo comando → tudo verde, inclusive os testes que já existiam. `cd apps/web && corepack pnpm exec vitest run`; `corepack pnpm -C apps/web run typecheck`; `cd apps/web && corepack pnpm exec eslint "app/[slug]/(painel)/painel/disponibilidade"` → 0 erros.

- [ ] **Step 5: Parar (sem commit).** Mensagem sugerida: `fix(web): painel de disponibilidade agrupa horários pela data de São Paulo`

---

## Fecho do grupo

- API: `corepack pnpm -C apps/api run typecheck`, `run lint` (0 erros; 21 avisos é o nível atual), `cd apps/api && corepack pnpm exec vitest run`, `corepack pnpm -C apps/api run test:integration`.
- Web: `corepack pnpm -C apps/web run typecheck`, `cd apps/web && corepack pnpm exec vitest run`.
- Conferência manual do dono, em 360 px: abrir `/minha-conta` deslogado (cai em `/login` e volta depois do login); no painel, abrir um horário às 22h e vê-lo no dia escolhido, na lista e no calendário.

## Riscos conhecidos e o que fica de fora

- **A migration da Task 1 roda em produção no próximo deploy**, se o `prisma migrate deploy` fizer parte dele. Isso é uma das conferências do Railway pendentes com o dono (G4-00). Até lá, o tenant `independente` de produção continua como está.
- **Efeito esperado da Task 2 (spec):** roteiros já publicados de operadoras PENDING ou REJECTED deixam de aparecer. As operadoras do conteúdo de lançamento precisam ser cadastradas como aprovadas.
- **Fora do escopo da Task 2**, por não estarem na lista do spec: os roteiros dentro do perfil público do guia (`guides.routes.ts:337` e `destinations/routes/public.route.ts:197`), a leitura pública de horários (`slots.route.ts:118`) e os favoritos (`me.routes.ts`). Neles um roteiro de operadora não aprovada ainda pode aparecer; a reserva continua barrada em `create.route.ts:142`. Fica para o dono decidir se entra no grupo 11 ou 12.
- **Aprovar o pedido de publicação de um guia** (rota de pedidos da equipe da plataforma) não confere a operadora. Com a Task 2 o pedido não é mais criado para operadora não aprovada; um pedido que já estava pendente antes ainda pode ser aprovado.
- **`formatTime` e `todayKey` usam o fuso do navegador**, não o de São Paulo. Para quem usa o painel fora do Brasil, a hora exibida e o corte de "hoje" seguem o fuso local. O spec só pede o agrupamento por dia; o relatório (`reports.routes.ts:45-48`) fica para o grupo 12.
- **Regra de aprovação roteiro a roteiro** não é decidida aqui (decisão D3).
