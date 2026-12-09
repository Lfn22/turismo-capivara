# Guias participantes, agenda por guia e ⓘ — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Guia aceito num roteiro de outro dono abre os próprios horários nele; cada guia (dono ou participante) só vê e mexe nos próprios horários e reservas; o painel mostra os roteiros para participar; a agenda deixa de confundir (sem campo Guia para guia, "Tamanho do grupo", sem campo Fim morto) e os números ganham ⓘ.

**Architecture:** Uma função nova `slotAccess` (em `apps/api/src/shared/auth/slot-access.ts`) decide o acesso a horários e devolve o escopo por guia; `canEditPackage` **não muda** (continua protegendo a edição do roteiro). Rotas de horário, reservas do guia, confirmar/cancelar, dashboard, depoimento e notificação passam a usar `slot.guideId` como dono da reserva. Duas rotas novas para o guia: `GET /guides/me/packages` (próprios + participando, com `tenantSlug`) e `GET /guides/me/package-catalog` (catálogo paginado com estado do vínculo). No site, componente `InfoTip` no `capi` e prop `info` nos campos.

**Tech Stack:** Fastify 5 + Prisma 7 + Zod + Vitest (API, testes unitários com Prisma mockado); Next.js 16.2 + React 19 + Vitest/Testing Library (web).

**Spec:** `docs/superpowers/specs/2026-12-09-guias-participantes-design.md`

**Estado:** ✅ **feature completa em 09/12/2026.** Grupos A–E executados e commitados (`f781cd9`..`894ef88`, mais o fechamento). Suites verdes: web 373, API 1183; typecheck e lint limpos.

## Global Constraints

- **Sem commits pelo agente.** Nas "Pausas" o dono testa e commita.
- `canEditPackage` (`shared/auth/edit-permissions.ts`) não muda. Toda regra nova de horário passa por `slotAccess`.
- Aceite (`PackageGuide.status = 'ACCEPTED'`) e aprovação do guia (`User.approvalStatus = 'APPROVED'`) são lidos do banco **a cada chamada**.
- Participante (não dono) só agenda em roteiro `active`, `publishedAt != null`, tenant `APPROVED`, destino não arquivado (usar `destinationNotArchived` de `modules/packages/package-visibility`). _(aprovado 09/12)_
- Mensagens de erro em português (`Acesso negado`, `Slot não encontrado`, …). Horário de outro guia → **404 `Slot não encontrado`** (não vaza existência).
- Respostas de reserva para guia continuam sem `customerCpfHash`, `customerPhone`, `cancelToken`, `idempotencyKey`.
- Pré-lançamento: catálogo só manda preço para guia aprovado; nada muda nas rotas públicas.
- Mobile-first: ⓘ abre ao toque, alvo ≥ 44px, texto ≥ 14px; hint curto fixo + detalhe no ⓘ, nunca a mesma frase duas vezes.
- Rodar `corepack pnpm -C apps/api test` e `corepack pnpm -C apps/web test` + `typecheck` ao fim de cada grupo.

## Review Focus

1. **IDOR:** participante (ou dono CONDUTOR) lendo, editando, bloqueando ou fechando horário de outro guia → 404/ignorado. Um teste por rota (Tasks 3–5).
2. **Aceite revogado / guia não aprovado / roteiro rascunho ou arquivado** → 403 ao criar (Task 3).
3. `canEditPackage` intacto: participante continua sem editar o roteiro (teste explícito, Task 1).
4. Reserva de outro tenant: guia do horário vê/confirma/cancela; dono CONDUTOR não (Tasks 6–7).
5. Catálogo: preço ausente para guia não aprovado; paginação limitada (máx. 24) (Task 9).

---

## Grupo A — Permissão de horários (API)

### Task 1: `slotAccess`

**Files:** Create `apps/api/src/shared/auth/slot-access.ts` + `apps/api/src/shared/auth/__tests__/slot-access.test.ts`

API:

```ts
type SlotAccess =
  | { kind: 'manager' } // ADMIN do tenant dono, equipe
  | { kind: 'guide'; guideProfileId: string; owner: boolean } // CONDUTOR dono ou participante
export async function slotAccess(
  user: EditUser,
  pkg: PkgForAccess,
  opts?: { forCreate?: boolean },
): Promise<SlotAccess | null>
export function slotScope(access: SlotAccess): Prisma.DepartureSlotWhereInput // {} | {guideId} | {OR:[{guideId},{guideId:null}]}
export function canTouchSlot(access: SlotAccess, slot: { guideId: string | null }): boolean
```

`PkgForAccess`: `id, tenantId, conductorId, active, publishedAt` + `tenant.approvalStatus` + destino (para arquivado).

- [x] Testes (falham primeiro): ADMIN do tenant → manager; ADMIN de outro tenant → null; SUPER_ADMIN → manager; CONDUTOR dono → guide owner; CONDUTOR aceito + aprovado + roteiro publicado → guide não-owner; aceito mas `PENDING`/`REJECTED`/`LEFT` → null; não aprovado → null; roteiro rascunho/oculto/tenant pendente/destino arquivado → null para participante e **não** para dono; CLIENTE → null; `slotScope` e `canTouchSlot` para cada tipo (dono toca `guideId null`, participante não); `canEditPackage` continua `false` para participante.
- [x] Implementar; `corepack pnpm -C apps/api exec vitest run src/shared/auth` verde.

### Task 2: criar horário (unitário e lote)

**Files:** `apps/api/src/modules/packages/routes/slots.route.ts` (POST `/slots`, POST `/slots/batch`), testes em `apps/api/src/modules/packages/packages.edit.routes.test.ts` (ou arquivo novo `slots.participant.test.ts` se o existente ficar grande).

- [x] Testes: participante de **outro tenant** cria horário para si → 201 com `guideId` dele; CONDUTOR sem `guideId` no unitário → escala a si mesmo; CONDUTOR passando `guideId` de outro → 403 (já é regra de `assertGuideAssignable`); sem aceite → 403; aceite revogado → 403; roteiro rascunho (participante) → 403; guia não aprovado → 403 (mensagem atual). Ajustar testes antigos que esperam 403 para "CONDUTOR que não é dono" quando ele é aceito.
- [x] Trocar `canEditPackage` por `slotAccess`; `guideId` opcional no schema unitário (obrigatório para manager); manter `isUnverifiedGuide`, `assertGuideAssignable`, `assertGuideFree`.

### Task 3: listar, calendário e guias escaláveis

**Files:** `slots.route.ts` (GET `/slots/manage`, GET `/slots/calendar`, GET `/assignable-guides`).

- [x] Testes: manager vê todos; dono CONDUTOR vê os dele + `guideId null`, **não** os do participante; participante vê só os dele; `assignable-guides` para CONDUTOR devolve só ele; sem acesso → 403.
- [x] Aplicar `slotScope` no `where`.

### Task 4: editar, bloquear dia, fechar horário

**Files:** `slots.route.ts` (PATCH `/slots/:slotId`, PATCH `/slots/block`, DELETE `/slots/:slotId`).

- [x] Testes de IDOR: participante editando/fechando horário do dono → 404; dono CONDUTOR editando/fechando horário do participante → 404; `block` do participante só fecha os horários dele no dia (os do dono ficam OPEN) e `SLOTS_HAVE_BOOKINGS` considera só os dele; manager segue fechando tudo.
- [x] Carregar `slot.guideId` + dados do pacote para `slotAccess`; `canTouchSlot` → senão 404; `block` filtra com `slotScope`.

**Achado na execução (09/12):** o `authenticate` (`shared/middlewares/authenticate.ts`) barra com 403 `Acesso negado a este tenant` qualquer usuário cujo `tenantId` difere do tenant do `:slug`. Exceção criada: rota marcada com `config: { allowCrossTenantGuide: true }` deixa passar **só CONDUTOR** (tipo em `shared/types/fastify.d.ts`); a rota decide com `slotAccess`. Marcadas as 8 rotas de horário. Testes: ADMIN de outro tenant continua barrado nelas; guia de outro tenant continua barrado em rota sem a marca. **Task 6** (confirmar/cancelar reserva) precisa da mesma marca.

**Pausa A:** testes da API verdes. Dono revisa e commita.

## Grupo B — Reservas, painel e avisos (API)

### Task 5: reservas do guia

**Files:** `apps/api/src/modules/guides/guides.routes.ts` (GET `/tenants/:slug/guides/me/bookings`), `modules/guides/__tests__/guide-bookings.test.ts`.

- [x] Testes: guia vê reservas dos horários dele em **outro** tenant; dono CONDUTOR não vê reservas dos horários do participante, vê os legados sem guia; campos sensíveis ausentes.
- [x] `where`: `OR: [{ slot: { guideId: profile.id } }, { slot: { guideId: null, package: { conductorId: sub } } }]`, sem `tenantId`; o slug continua exigido igual ao do guia (é o painel dele); incluir `tenant: { slug, name }` na resposta para o web saber onde agir.

### Task 6: confirmar e cancelar reserva

**Files:** `apps/api/src/modules/bookings/routes/admin.route.ts` (~l.119–132 e ~l.189–202) + testes de confirmar/cancelar.

- [x] Testes: guia do horário (outro tenant, URL com slug do tenant do roteiro) confirma e cancela → ok; dono CONDUTOR em reserva do horário do participante → 403; ADMIN do tenant segue ok; CONDUTOR qualquer → 403.
- [x] Regra CONDUTOR: `slot.guideId === profile.id` ou (`slot.guideId === null` e `package.conductorId === sub`); a checagem de tenant do usuário não se aplica ao guia do horário.

### Task 7: dashboard, depoimento e notificação

**Files:** `modules/dashboard/dashboard.routes.ts`, `modules/guides/guides.routes.ts` (~l.510 depoimento), `modules/notifications/booking-events.ts` + testes (`__tests__/dashboard.test.ts`, `booking-events.test.ts`).

- [x] Dashboard do CONDUTOR: escopo `guideId = perfil` OU (`guideId null` e dono); contagens só disso.
- [x] Depoimento: se `slot.guideId` existe, só esse guia.
- [x] Notificação: destinatários = admins do tenant + usuário do guia do horário; dono CONDUTOR só se `guideId` é dele ou null. Teste com horário de participante: participante notificado, dono não.

### Task 8: `GET /guides/me/packages`

**Files:** `modules/memberships/my-memberships.routes.ts` (ou arquivo novo no mesmo módulo) + teste.

Resposta: `{ own: Pkg[], participating: Pkg[] }`, `Pkg = { id, name, photo, status, tenantSlug, tenantName, destinationTitle }`. `own` = `conductorId = sub`, exceto ocultos; `participating` = `PackageGuide` ACCEPTED em roteiros que não são dele, só os que passam na regra de participante.

- [x] Testes: separa próprios/participando; não lista REJECTED/PENDING/LEFT; não lista roteiro arquivado; CLIENTE/ADMIN → 403.

### Task 9: `GET /guides/me/package-catalog`

Query (Zod): `q?` (≤ 80), `destination?` (slug), `page` (≥1, default 1), `pageSize` (default 12, máx. 24). Só roteiros publicados, ativos, tenant aprovado, destino não arquivado, que **não** são do guia. Item: `{ id, name, photo, tenantSlug, tenantName, destinationSlug, destinationTitle, state: 'NONE'|'PENDING'|'REJECTED'|'IN', price?, extraGuidePrice? }` (preço só se guia aprovado). Também `{ total, page, pageSize, destinations: [{slug,title}] }` para o filtro.

- [x] Testes: paginação e limite; busca case-insensitive; filtro destino; exclui próprios; estado do vínculo; sem preço para não aprovado; query inválida → 400.

**Pausa B:** testes da API verdes. Dono revisa e commita.

## Grupo C — ⓘ (web)

### Task 10: `InfoTip` e prop `info`

**Files:** Create `apps/web/src/components/ui/capi/InfoTip.tsx` + `__tests__/InfoTip.test.tsx`; Modify `capi/Input.tsx` (`FieldBase` aceita `info?: ReactNode`, renderiza o InfoTip **irmão** do `<label>`), `capi/index.ts`.

- [x] Testes: fechado por padrão; toque abre (`aria-expanded=true`, texto visível, `aria-controls`); toque de novo/Esc/clique fora fecha; `aria-label="Mais informações sobre {rótulo}"`; clicar no ⓘ não foca/abre o campo; `Input`/`Select` com `info` mostram o botão.
- [x] Implementar (ícone `Info` do lucide, alvo `--touch-target`).

### Task 11: ⓘ nos números

Aplicar os textos da spec 5.4 (hint curto fica, detalhe vai para o ⓘ):

- [x] Roteiro: `PackageEditor.tsx` (~l.344–370), `painel/roteiros/novo/page.tsx` (~l.148–173), `super-admin/roteiros/novo/NovoRoteiroClient.tsx` — valor do grupo, guia extra, duração.
- [x] Reserva: `src/components/ui/BookingForm.tsx` (~l.198–243) — número de pessoas e resumo.
- [x] Página pública do roteiro (`[slug]/(public)/roteiros/[packageId]/page.tsx` ~l.271, 369) — guia extra (só quando o preço aparece).
- [x] Painel "Meus roteiros" card: preço "/grupo" com ⓘ; remover "até {capacity}". Idem `super-admin/roteiros/RoteirosClient.tsx:188`.
- [x] Atualizar testes que assertam os hints antigos (`PackageEditor.test.tsx:48-60`, `roteiros/novo/page.test.tsx`, `BookingForm.test.tsx`).

**Pausa C:** testes do web verdes.

## Grupo D — Telas do guia (web)

### Task 12: Agenda

**Files:** `app/[slug]/(painel)/painel/disponibilidade/page.tsx` + `page.test.tsx`.

- [x] Testes: CONDUTOR carrega `/guides/me/packages` (próprios + participando) e chama as rotas com o `tenantSlug` **de cada roteiro**; ADMIN continua com `/tenants/{slug}/manage/packages`; CONDUTOR não vê o campo Guia e o POST vai sem `guideId`; sem roteiros → aviso com "Criar roteiro" e "Participar de um roteiro" (link para Meus roteiros#participar) e sem skeleton travado; guia não aprovado → aviso de verificação; "Tamanho do grupo" com opções "Até 8 pessoas (1 guia)"…"Até 40 pessoas (5 guias)" e ⓘ; campo Fim removido _(aprovado 09/12)_; ⓘ no Início e na legenda.
- [x] Implementar; nome do roteiro participante mostra a agência ("Trilha X · Agência Y").

### Task 13: Meus roteiros

**Files:** `app/[slug]/(painel)/painel/roteiros/page.tsx`; Create `src/components/painel/RoteiroCard.tsx` (extraído) e `src/components/painel/CatalogoRoteiros.tsx` (client: busca, filtro de destino, paginação, botões de vínculo) + testes.

- [x] Testes do `CatalogoRoteiros`: renderiza itens e estados (Pedir / Pedido enviado / Recusado — pedir de novo); pedir chama `POST /packages/:id/guides/me` e atualiza o estado; busca e filtro refazem a chamada; paginação; sem preço para não aprovado ("Disponível após verificação"); lista vazia.
- [x] Página: blocos "Meus roteiros", "Roteiros em que você participa" (de `/guides/me/packages`, com atalho para a agenda) e "Participar de outros roteiros" (`id="participar"`). Só CONDUTOR vê os dois blocos novos. Estado vazio cita os dois caminhos.

### Task 14: Reservas do guia no painel

**Files:** `app/[slug]/(painel)/painel/reservas/page.tsx` (+ teste ~l.70).

- [x] Ações de confirmar/cancelar usam o `tenant.slug` da reserva (pode ser de outro tenant); teste com reserva de outro tenant.

**Pausa D:** suites completas da API e do web + typecheck verdes. Teste manual no celular (fluxo do João): cadastrar guia → pedir para participar → equipe aceita → abrir horário → ver na agenda só os dele.

## Grupo E — Revisão

- [x] Revisão independente (agente revisor) focada no _Review Focus_ acima, com o diff completo. **09/12: sem achado de IDOR, escalonamento ou vazamento sério.**
- [x] Corrigir achados confirmados; rodar as suites de novo (web 373, API 1183, verdes):
  - `guides/me/bookings` devolvia `paymentId`/`paymentUrl` (não usados no painel) — agora removidos da resposta, com teste.
  - Agenda usava `Promise.all` nos horários de cada roteiro: um roteiro com falha (ex.: aceite revogado) derrubava a agenda toda — trocado por `Promise.allSettled`, erro só se todos falharem, com teste.
  - Mantido de propósito: `isBookingGuide` não exige aceite vigente. Ao sair do roteiro, `cancelFutureSlots` já cancela e estorna os horários futuros do guia; o que sobra são reservas dele.

**Achados da execução que mudaram o plano:** barreira de tenant no `authenticate` (ver Grupo A); `approved` explícito na resposta do catálogo (o web precisa saber se o guia pode pedir); o ⓘ público do guia extra usa `AJUDA.guiaExtraPublico` (sem a frase de preenchimento do formulário); dica do valor do grupo sem "por pessoa" (teste existente proíbe o texto na tela de novo roteiro).
