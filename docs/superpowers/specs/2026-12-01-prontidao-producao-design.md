# Design Spec: Prontidão para Produção — CAPI (turismo-capivara)

**Data:** 2026-12-01
**Origem:** auditoria de prontidão em 8 domínios (arquitetura, segurança, backend, frontend, infra, observabilidade, lógica de negócio, pagamentos) + medição de modularidade, histórico git e contrato web↔API.
**Abordagem escolhida:** Caminho A — corrigir achado por achado, no lugar onde está.
**Organização:** 3 marcos por prazo. Dentro de cada marco, a ordem da lista é a ordem de execução.

---

## 1. Intenção

Deixar a plataforma apresentável a guias e instituições até o Natal de 2026 e segura para receber dinheiro real logo depois.

"Pronta", nas palavras do dono do produto:

1. cadastro fácil e simples de guias;
2. monitoramento pela equipe de produção;
3. distribuição de cargos de admin para conferência de destinos e roteiros;
4. reserva fácil, segura, prática e intuitiva para o turista;
5. repasse fácil, seguro e rápido para o guia, com a taxa da plataforma paga pelo turista e o guia recebendo o valor dele inteiro.

Situação: **nenhuma reserva paga de verdade aconteceu até hoje.** Não há dinheiro de cliente a migrar. O gateway atual é Mercado Pago, só PIX.

## 2. Objetivos, não-objetivos e anti-objetivos

**Objetivos**

- Marco 1: o fluxo reservar → ver o QR → pagar (sandbox) → confirmar → consultar → cancelar → repagar funciona de ponta a ponta, e o cadastro e o painel do guia não têm tela quebrada.
- Marco 2: nenhum caminho conhecido em que o turista paga e fica sem reserva ou sem reembolso.
- `pnpm` typecheck, lint e testes verdes na API e no web ao fim de cada marco.

**Não-objetivos (decididos)**

- Não criar camada de serviço/domínio nem unificar as 5 cópias de "liberar vaga". Cada cópia é corrigida onde está.
- Não criar pacote de contrato compartilhado web↔API. Cada divergência é corrigida nos dois lados à mão.
- Não implementar o repasse ao guia neste spec (ver seção 8).
- Não trocar de gateway.
- Não mexer em design visual: fontes, ícones, layout e seções ficam como estão.

**Anti-objetivos (fariam o trabalho fracassar mesmo "funcionando")**

- Correção sem teste que reproduza o defeito. O histórico mostra 97% dos fixes sem teste e os mesmos temas voltando; o spec de 2026-11-21 já havia "corrigido" o double-release do cancelamento (W1-04) e o achado reapareceu.
- Um commit com vários achados. Cada item deste documento é uma mudança isolada.
- "Melhorar" código vizinho ao achado.

## 3. Restrições

- **Prazo:** apresentação até 2026-12-24; lançamento logo depois.
- **Commits são manuais.** Quem executa prepara a mudança e para; o dono testa e commita. Nunca commitar automaticamente.
- **Respostas e perguntas ao dono em PT-BR.** Mensagens de erro da API em português.
- **Mobile-first** em qualquer tela tocada (`100dvh`, `clamp()`, iOS Safari).
- **Nome na UI é "CAPI".** Código interno não muda.
- **IDs são CUID,** não UUID.
- Zod em toda rota; `prisma.$transaction` em operação de reserva.
- **Nenhuma chamada real ao Mercado Pago em teste.** Sandbox só em verificação manual.

## 4. Abordagens consideradas

|                   | Descrição                                                                        | Troca                                                                                                                                                                              |
| ----------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A (escolhida)** | Corrigir achado por achado, no lugar                                             | Início mais rápido e mudanças pequenas. Mantém a regra de vaga em 5 cópias e o contrato web↔API à mão; o repasse entra depois sobre um núcleo que hoje não guarda o valor cobrado. |
| B                 | Reconstruir o núcleo de reserva/pagamento e o contrato web↔API, remendar o resto | Resolve a causa comum de vários achados e prepara o repasse. Primeiras entregas demoram mais; apertado para três semanas.                                                          |
| C                 | Reescrever a plataforma                                                          | Descartada: 21 módulos sem ciclos e estrutura de telas reconhecível não justificam.                                                                                                |

A foi escolhida pelo dono. Para compensar o risco conhecido de A (recorrência), este spec impõe a regra da seção 5.

## 5. Regra de execução de cada item

1. Escrever o teste que reproduz o defeito e vê-lo falhar.
2. Corrigir só o necessário.
3. Ver o teste passar e rodar a suíte do app tocado.
4. Parar para o dono testar e commitar.

**Testes de corrida precisam de banco real.** Hoje os 68 arquivos de teste da API mockam o Prisma, então `FOR UPDATE` e guardas de `updateMany` nunca são exercitados. Decisão de quem escreveu o spec (não do dono): criar **um** arquivo de teste de integração contra o Postgres do `docker-compose.yml`, usado só pelos itens M1-06 e M2-06, rodando fora do `pnpm test` padrão (script próprio). Como montar isso fica a cargo de quem executa.

## 6. Marco 0 — Hoje (ação do dono, fora do código)

- **M0-01 Rotacionar a senha do Postgres no Railway.** A connection string está no commit `2241f18` (`query-db.mjs`), presente em `origin/main`. Depois: conferir se o repositório é público e ativar secret scanning. Reescrever o histórico é opcional e fica para depois da rotação.

## 7. Marco 1 — Apresentação (até 2026-12-24)

Caminhos relativos a `apps/api/src/` (API) e `apps/web/` (web).

### Pagamento confirma

**M1-01 Webhook descarta a aprovação**

- Arquivo: `modules/webhooks/webhooks.routes.ts:131-142`
- Defeito: grava `ProcessedWebhookEvent{id: paymentId}` antes de processar e para qualquer status. `payment.created` (pending) consome a chave; `payment.updated` (approved) vira "deduplicated".
- Fix: remover a deduplicação por `paymentId`. A transição `updateMany where status='PENDING'` (`:184-186`) já é idempotente.
- Teste: duas entregas do mesmo `paymentId`, primeiro `pending`, depois `approved` → reserva CONFIRMED.

**M1-02 Falha ao consultar o MP responde 200**

- Arquivo: `modules/webhooks/webhooks.routes.ts:112-118`
- Fix: responder 502 no `catch`, para o MP reenviar.
- Teste: `Payment.get` rejeita → status 5xx.

### Turista vê e acompanha a reserva

**M1-03 Checkout, confirmação e polling recebem 401**

- Arquivos web: `app/api/[slug]/bookings/[id]/route.ts:23-27`, `app/api/[slug]/bookings/[id]/status/route.ts:23-27`, `app/[slug]/(public)/confirmacao/page.tsx:52-55`
- Arquivo API: `modules/bookings/routes/admin.route.ts:23-27` (`GET /tenants/:slug/bookings/:id` exige staff)
- Fix: nova rota pública de leitura na API que devolve a reserva por `id` + `email` do cliente (os dois já estão na URL do checkout), com rate limit, `select` explícito sem `cancelToken`, `idempotencyKey` e CPF. Os dois handlers do web e a página de confirmação passam a usá-la. A rota de staff não muda.
- Teste API: id+email corretos → 200 com `qrCode`, `status`, `expiresAt`; email errado → 404. Verificação manual: criar reserva e ver o QR.

**M1-04 Código da reserva: 8 caracteres gravados, 6 exigidos**

- Arquivos: `modules/bookings/booking.service.ts:122` (grava `slice(-8)`), `modules/bookings/bookings.schemas.ts:6` (`length(6)`), `src/components/ui/MinhaReservaClient.tsx:174-178,237`, `modules/bookings/emails/booking-created-email.ts:28` (mostra o id inteiro)
- Fix: o código tem 8 caracteres em todo lugar. Schema aceita 6 a 8 (reservas antigas de teste têm 6). Web pede "código da reserva" com até 8. O e-mail mostra `booking.code`, não o id.
- Teste: lookup com o código de 8 retornado na criação → 200.

**M1-05 Cancelar e repagar pelo autoatendimento**

- Arquivos: `MinhaReservaClient.tsx:90,117`, `bookings.schemas.ts:11-22`, `modules/bookings/routes/cancel.route.ts`, `routes/repay.route.ts`, `emails/booking-created-email.ts:23`
- Defeitos: web cancela com `{email, code}` e a API exige `{token}`; o link do e-mail aponta para `https://{slug}.capi.com.br/minha-reserva/cancelar`, página que não existe; web repaga sem o `cpf` exigido.
- Fix:
  - `cancel-self` passa a aceitar `{token}` **ou** `{email, code}`.
  - Criar a página `app/[slug]/(public)/minha-reserva/cancelar/page.tsx`, que lê `?token=` e confirma o cancelamento.
  - Link do e-mail vira `${WEB_URL}/${slug}/minha-reserva/cancelar?token=…`.
  - Formulário de repagamento ganha o campo CPF.
- Teste: os 5 testes de repay hoje vermelhos em `__tests__/self-service.test.ts` (enviar `cpf`) voltam a passar; cancelamento por email+code → 200; por token → 200.

### Vaga e cobrança consistentes

**M1-06 Liberações de vaga sem guarda (overbooking)**

- Arquivos: `routes/admin.route.ts:130-155`, `routes/cancel.route.ts:69-97`, `modules/webhooks/webhooks.routes.ts:227-255`, `routes/repay.route.ts:59,107-123`
- Fix, em cada um dos quatro lugares e seguindo o que `bookings/expiry.job.ts:59-87` já faz: dentro da transação, `SELECT … FOR UPDATE` no slot, `updateMany` da reserva com o status esperado no `where`, e só mexer em `booked` (com `increment`/`decrement`, nunca valor absoluto) se `count === 1`.
- Teste (integração, banco real): dois cancelamentos simultâneos da mesma reserva decrementam uma vez; cancelamento admin concorrente com criação de reserva não perde o incremento; dois repays simultâneos incrementam uma vez.

**M1-07 Cancelar reserva pendente deixa o PIX pagável**

- Arquivos: `routes/admin.route.ts:130-155`, `routes/cancel.route.ts:74-97`, `modules/packages/routes/slots.route.ts:576-584`
- Fix: após cancelar reserva PENDING com `paymentId`, chamar `cancelPixPayment` (já existe em `services/payment.service.ts:117`). Falha da chamada é logada com `bookingId` e não desfaz o cancelamento.
- Teste: cancelar PENDING → `cancelPixPayment` chamado com o `paymentId`.

**M1-08 Reserva em slot que já passou**

- Arquivo: `modules/bookings/booking.service.ts:87-109`
- Fix: recusar dentro da transação quando `startsAt <= now()`, com erro `SLOT_UNAVAILABLE`.
- Teste: slot no passado → 422/409 conforme o padrão do módulo, sem criar cobrança.

**M1-08b Repagamento gera PIX novo de verdade** (decisão de quem escreveu o spec: puxado do Marco 2 porque o repay está no critério de aceite da apresentação)

- Arquivos: `services/payment.service.ts:76` (`idempotencyKey: bookingId`), `routes/repay.route.ts:80-86`, `modules/webhooks/webhooks.routes.ts:227-255`
- Defeitos: o repay reutiliza a chave de idempotência da cobrança original, então o MP tende a devolver o PIX antigo já vencido (confirmar em sandbox); um `cancelled` tardio do PIX antigo chega com o mesmo `external_reference` e pode expirar a reserva recém-repaga.
- Fix: chave de idempotência por tentativa no repay; no webhook, o ramo `cancelled`/`rejected` só age se `payment.id === booking.paymentId`.
- Teste: repay envia chave diferente da criação; webhook `cancelled` de um `paymentId` que não é o atual da reserva → no-op.

**M1-09 Expiração roda de hora em hora e o lock pode ficar preso**

- Arquivos: `modules/bookings/expiry.job.ts:12,15-16,126`, `modules/notifications/digest.job.ts:13-14,89`
- Fix: cron de expiração a cada 5 minutos; trocar `pg_try_advisory_lock`/`unlock` por `pg_try_advisory_xact_lock` dentro de `$transaction` nos dois jobs.
- Teste: unidade do agendamento; verificação manual de que uma reserva vencida expira em até 5 min.

### Cadastro e painel do guia

**M1-10 Tenant `independente` nasce sem aprovação**

- Arquivo: `modules/guide-signup/guide-signup.routes.ts:131-133`
- Fix: criar com `approvalStatus: 'APPROVED'`. Conferir o valor em produção (item da seção 9).
- Teste: cadastro de guia autônomo → tenant aprovado.

**M1-11 `affiliation` no código, `affiliations` no schema**

- Arquivos: `guide-signup.routes.ts:215`, `guide-signup/platform-guides.routes.ts:97`, `prisma/schema.prisma:174`
- Primeiro passo é verificar: rodar `prisma generate` + `tsc --noEmit` em ambiente limpo. Se quebrar, alinhar código ao schema. Se não quebrar, registrar e fechar.

**M1-12 Listas de guias sempre vazias (formato de resposta)**

- A API devolve `{data, nextCursor, hasMore}`; o web espera array ou `{guides}`/`{packages}`.
- Arquivos web: `app/[slug]/(painel)/painel/disponibilidade/page.tsx:130-133`, `app/[slug]/(public)/guias/page.tsx:35`, `app/[slug]/(public)/guias/[guideId]/page.tsx:73`
- Fix: ler `data` nos três lugares.
- Teste: teste de componente com o formato real da API; verificação manual do select de guia ao criar slot.

**M1-13 Detalhe da viagem não mostra o guia**

- Arquivos: `app/(turista)/minha-conta/viagens/[id]/page.tsx:24-25` (espera `guideName`, `guidePhotoUrl`), `modules/me/me.routes.ts:287-292` (devolve `conductor: {name, photoUrl}`)
- Fix: o web lê `conductor`.

**M1-14 Salvar perfil com bio vazia dá 400**

- Arquivos: `app/[slug]/(painel)/painel/perfil/page.tsx:189`, `modules/guides/guides.routes.ts:26`
- Fix: schema aceita `nullable()`.

**M1-15 `/minha-conta` sem sessão redireciona para host errado**

- Arquivo: `apps/web/middleware.ts:118-134`
- Fix: tratar `/minha-conta` e `/conta` como o grupo que vai para `/login?callbackUrl=`; slug vazio nunca gera `//login`.
- Teste: unidade do middleware para `/minha-conta` e `/minha-conta/viagens`.

### Conferência por admins

**M1-16 Operadora não aprovada aparece na busca**

- Arquivos: `modules/packages/routes/search.route.ts:58-61`, `routes/public.route.ts:56-59`, `routes/crud.route.ts:217-235`
- Fix: filtrar `tenant.approvalStatus = 'APPROVED'` nas listagens públicas e exigir o mesmo ao publicar.
- Teste: roteiro de tenant PENDING não aparece em `/packages/search`.
- Ver pergunta em aberto na seção 10 sobre conferência roteiro a roteiro.

### Deploy e segurança que não podem esperar

**M1-17 Dependências com falhas críticas**

- `next` 16.2.1 → ≥16.4.1, `next-auth` → ≥4.24.15, `fastify` → ≥5.12.2, `@fastify/jwt`/`fast-jwt`, `zod`, `maplibre-gl`. Confirmar as versões-alvo com `pnpm audit --prod` no dia.
- Um pacote por vez, com build e testes entre cada um.

**M1-18 Build de produção sem lockfile**

- Arquivos: `apps/api/Dockerfile:6-8`, `apps/web/Dockerfile:6-8`
- Fix: contexto de build na raiz do repo, copiar `pnpm-lock.yaml`, `pnpm install --frozen-lockfile --filter`. Exige ajustar Root Directory/`dockerfilePath` no Railway (ação do dono).

**M1-19 `prisma.config.ts` fora da imagem; migration em dois lugares**

- Arquivos: `apps/api/Dockerfile:20-28`, `apps/api/railway.json:9`
- Primeiro passo é conferir o log do último deploy (seção 9). Fix: copiar `prisma.config.ts` para o runtime; migration só no `preDeployCommand`; `CMD ["node","dist/app.js"]`.

**M1-20 Uma configuração de deploy por serviço**

- Remover `apps/api/railway.toml`, `apps/api/Procfile`, `apps/api/nixpacks.toml` e o `Dockerfile` da raiz, depois de confirmar no painel qual está em uso (seção 9).

**M1-21 `NEXT_PUBLIC_*` no build do web**

- Só se o web roda no Railway (seção 9). Fix: `ARG`/`ENV` no estágio builder de `apps/web/Dockerfile`.

**M1-22 Rate limit conta o servidor Next como um cliente**

- Arquivos: `app.ts:74,110-125`; handlers em `apps/web/app/api/**` e `lib/auth.ts:52`
- Fix: o web repassa o IP do cliente em um header próprio acompanhado de um segredo compartilhado (nova env nos dois apps); a API usa esse IP como chave do rate limit só quando o segredo confere. `trustProxy` passa de `true` para 1 hop.
- Teste: duas requisições com IPs de cliente diferentes não dividem o balde; header sem segredo é ignorado.

### Monitoramento mínimo

**M1-23 Sentry obrigatório em produção**

- Arquivo: `shared/env.ts:33-51`. `SENTRY_DSN` passa a ser exigido no `superRefine` de produção.

**M1-24 Erros 4xx viram 500**

- Arquivo: `app.ts:209-226`. Respeitar `err.statusCode < 500` (responde com o status, `log.warn`, sem Sentry).
- Teste: JSON malformado → 400 no app real.

**M1-25 Falha de pagamento não chega ao Sentry**

- Arquivos: `services/payment.service.ts:100-113`, `modules/webhooks/webhooks.routes.ts:116`
- Fix: `Sentry.captureException` com `bookingId`/`paymentId` nos dois pontos.

**M1-26 Código de troca de e-mail no stdout**

- Arquivo: `modules/account/account.routes.ts:202`. Só fora de produção, via `request.log`.

**M1-27 Monitor de uptime externo** (ação do dono): `/health` da API e home do web.

### Fecho do marco

**M1-28 Lint do web vermelho** — 25 erros (`MapWidget.tsx:28-30`, `CheckoutClient.tsx:120` e os demais que `pnpm -C apps/web run lint` listar).

**M1-29 Roteiro de verificação manual em sandbox**: cadastrar guia → aprovar → criar roteiro e slot → reservar → ver QR → pagar no sandbox → reserva confirma → consultar → cancelar → repagar uma expirada. Registrar o resultado de cada passo.

## 8. Marco 2 — Lançamento (antes de dinheiro real)

Mesma regra de execução. Detalhe de arquivo e linha de cada achado está em `docs/superpowers/audits/2026-12-01-auditoria-prontidao.md`; aqui fica o que cada item precisa entregar.

- **M2-01 Reembolso ao cancelar reserva paga.** `POST /v1/payments/{id}/refunds` com chave de idempotência, nos cancelamentos de `cancel.route.ts` e `admin.route.ts`. Percentual conforme os termos (`apps/web/app/termos/page.tsx:51-62`: 100/80/50%). Estado do reembolso persistido na reserva; falha deixa pendência visível para a equipe.
- **M2-02 Pagamento aprovado em reserva cancelada/expirada** (`webhooks.routes.ts:170-179`): reembolsar automaticamente e alertar.
- **M2-03 Reconciliação antes de expirar** (`expiry.job.ts`): consultar o pagamento no MP; se aprovado, confirmar em vez de expirar.
- **M2-04 `refunded` e `charged_back`** no webhook: reserva sai de CONFIRMED, vaga liberada, alerta.
- **M2-05 Valor gravado na reserva.** Campos de valor unitário e total em `Booking`, preenchidos na criação; cobrança, repay, relatórios e dashboard passam a usá-los; cálculo em centavos/Decimal com 2 casas. Webhook confere `payment.id`, valor e moeda.
- **M2-06 Repay:** `expiresAt` igual ao da criação e valor vindo da reserva (a chave por tentativa já entrou no M1-08b).
- **M2-07 Expiração do PIX** com margem sobre o mínimo de 30 min do MP; `notification_url` por env; validar em sandbox o formato do `ts` da assinatura e `data.id` da query.
- **M2-08 LGPD e conta:** export e exclusão por `userId` (é isso que fecha o acesso a reservas de terceiros); exclusão pede senha e revoga tokens. Verificação de e-mail no cadastro só marca o e-mail como verificado e não bloqueia login nem reserva, para não pesar no "cadastro fácil" (decisão de quem escreveu o spec).
- **M2-09 Trilha de auditoria** nas transições de reserva e nas aprovações, com `actorId` e `tenantId` em coluna.
- **M2-10 Slots:** batch valida `guideId` do tenant e limita o intervalo; PATCH recusa `capacity < booked`; fuso `America/Sao_Paulo` explícito em batch, bloqueio e relatório.
- **M2-11 Deploy:** "Wait for CI" no Railway, lint e testes do web no CI, `pnpm audit --prod` no CI, ambiente de staging com credenciais de teste do MP, runbook de rollback.
- **M2-12 Migrations:** `prisma migrate status` em produção e checagem de duplicatas antes do próximo deploy.
- **M2-13 Restante dos achados médios e baixos** dos relatórios, triados com o dono no início do marco.

**Repasse ao guia fica fora deste spec.** Regras já decididas pelo dono, para o spec próprio:

- o guia define o preço e recebe esse valor inteiro; a taxa da plataforma é somada por cima e paga pelo turista;
- provável repasse em duas metades (a combinar com os guias): a primeira só depois que o prazo de arrependimento passa, a segunda no momento do passeio.

Proposta de quem escreveu o spec, ainda não confirmada: reserva feita a menos de 7 dias do passeio paga tudo no passeio.

Dependências externas antes de desenhar o repasse: resposta do comercial do Mercado Pago (Payouts; split com PIX) e parecer de advogado sobre o enquadramento no Banco Central de receber o valor integral e repassar.

## 9. A conferir fora do código (dono)

1. Railway: qual config e Dockerfile a API usa; log do último pre-deploy (`prisma migrate deploy` rodou?); o web está no Railway ou na Vercel; backups do Postgres; número de réplicas.
2. Produção: `approvalStatus` dos tenants reais, incluindo `independente`; se o seed rodou com as senhas padrão.
3. Mercado Pago: URL de webhook e tópico `payment` cadastrados; credenciais de produção.

## 10. Pergunta em aberto para o dono

**Conferência de roteiros.** Hoje destinos passam por aprovação e roteiros não. O item M1-16 só impede que operadora não aprovada publique. Isso basta para a apresentação, ou cada roteiro precisa ser aprovado por um admin antes de aparecer? A segunda opção é funcionalidade nova, não correção, e não cabe no Marco 1 sem tirar outra coisa.

## 11. O que fica a cargo de quem executa

- Como montar o teste de integração com banco real (seção 5).
- Nome e caminho exatos da rota pública de leitura de reserva (M1-03) e do header/env do IP do cliente (M1-22).
- Códigos HTTP e mensagens de erro, seguindo o padrão do módulo tocado.
- Ordem dentro de um mesmo bloco quando um item destravar outro.
