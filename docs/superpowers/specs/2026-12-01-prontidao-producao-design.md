# Design Spec: Prontidão para Produção — CAPI (turismo-capivara)

**Data:** 2026-12-01 · **Revisado:** 2026-12-02, depois da revalidação contra `main` em `b037873`
**Origem:** auditoria de prontidão em 8 domínios (`docs/superpowers/audits/2026-12-01-auditoria-prontidao.md`), feita sobre o commit `22a7e6a`, e revalidação de todos os achados no código atual em 2026-12-02.
**Abordagem:** Caminho A — corrigir achado por achado, no lugar onde está. Confirmada pelo dono em 2026-12-02.
**Organização:** grupos pequenos de tasks. Um grupo é entregue, o dono testa e commita, e só então começa o próximo. Nada é executado em bloco único (pedido do dono em 2026-12-02).

**Sobre as evidências:** os status e as linhas citadas vêm de leitura de código em 2026-12-02; nenhum defeito foi reproduzido em execução. Quem executa confere a linha antes de mexer, e o teste do passo 1 da seção 5 é o que confirma o defeito.

---

## 1. Intenção

Deixar a plataforma apresentável a guias e instituições até o Natal de 2026 e segura para receber dinheiro real logo depois.

"Pronta", nas palavras do dono do produto:

1. cadastro fácil e simples de guias;
2. monitoramento pela equipe de produção;
3. distribuição de cargos de admin para conferência de destinos e roteiros;
4. reserva fácil, segura, prática e intuitiva para o turista;
5. repasse fácil, seguro e rápido para o guia, com a taxa da plataforma paga pelo turista e o guia recebendo o valor dele inteiro.

Situação: **nenhuma reserva paga de verdade aconteceu até hoje.** Não há dinheiro de cliente a migrar. O gateway é Mercado Pago, só PIX.

## 2. Objetivos, não-objetivos e anti-objetivos

**Objetivos**

- Marco 1 (grupos 1 a 6): o fluxo reservar → ver o QR → pagar (sandbox) → confirmar → consultar → cancelar → repagar funciona de ponta a ponta, sem tela quebrada no cadastro e no painel do guia, com deploy reproduzível e alerta quando algo falha.
- Marco 2 (grupos 7 a 12): nenhum caminho conhecido em que o turista paga e fica sem reserva ou sem reembolso.
- Typecheck, lint e testes verdes na API e no web ao fim de cada grupo.

**Não-objetivos (decididos)**

- Não criar camada de serviço/domínio. O cancelamento já passa por um caminho único (`modules/bookings/cancel-booking.ts`); as demais liberações de vaga ficam onde estão.
- Não criar pacote de contrato compartilhado web↔API.
- Não implementar o repasse ao guia neste spec (seção 9).
- Não trocar de gateway.
- Não mexer em design visual: fontes, ícones, layout e seções ficam como estão.

**Anti-objetivos (fariam o trabalho fracassar mesmo "funcionando")**

- Correção sem teste que reproduza o defeito.
- Uma mudança com vários achados. Cada item deste documento é uma mudança isolada.
- "Melhorar" código vizinho ao achado.

## 3. Restrições

- **Prazo:** apresentação até 2026-12-24; lançamento logo depois.
- **Commits são manuais.** Quem executa prepara a mudança e para; o dono testa e commita.
- **Respostas e perguntas ao dono em PT-BR.** Mensagens de erro da API em português.
- **Mobile-first** em qualquer tela tocada (`100dvh`, `clamp()`, iOS Safari).
- **Nome na UI é "CAPI".** Código interno não muda.
- **IDs são CUID,** não UUID.
- Zod em toda rota; `prisma.$transaction` em operação de reserva.
- **Nenhuma chamada real ao Mercado Pago em teste.** Sandbox só em verificação manual.

## 4. Estado em 2026-12-02

Verificações no código atual: API com typecheck, lint (21 avisos) e 981 testes passando; web com typecheck, build e 278 testes passando e **lint falhando com 25 erros**; `pnpm audit --prod` com 10 críticas e 54 altas.

Dos 161 achados revalidados: 32 corrigidos, 32 parciais, 95 persistem, 2 deixaram de se aplicar.

**Itens da versão anterior deste spec já resolvidos no código** (não voltam a ser tasks):

| Item antigo   | Assunto                                                    | Onde está hoje                                                                                                            |
| ------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| M1-01         | Webhook descartava a aprovação                             | dedupe por `paymentId:status`, marcado só após sucesso (`webhooks.routes.ts:347-353,386`)                                 |
| M1-02         | Falha ao consultar o MP respondia 200                      | responde 503 (`webhooks.routes.ts:328-332`)                                                                               |
| M1-03         | Checkout e confirmação recebiam 401                        | rota pública por id + e-mail (`bookings/routes/admin.route.ts:27-86`)                                                     |
| M1-04, M1-05  | Código da reserva, cancelar e repagar pelo autoatendimento | código de 6 caracteres; `cancel-self` aceita `{token}` ou `{email, code}`; página de cancelamento criada; repay envia CPF |
| M1-06         | Liberações de vaga sem guarda                              | `cancel-booking.ts:42-65` e webhook com lock e guarda de status                                                           |
| M1-07         | Cancelar pendente deixava o PIX pagável                    | `cancel-booking.ts:74-78`                                                                                                 |
| M1-08         | Reserva em slot passado                                    | corte de 24h dentro da transação (`booking.service.ts:152`)                                                               |
| M1-08b        | Repay com PIX novo                                         | chave por tentativa (`repay.route.ts:116`); cobrança antiga não expira a reserva                                          |
| M1-09         | Expiração de hora em hora e lock preso                     | cron de 5 min; `pg_try_advisory_xact_lock`                                                                                |
| M1-11 a M1-14 | `affiliations`, listas de guias, guia na viagem, bio vazia | corrigidos                                                                                                                |
| M1-21         | `NEXT_PUBLIC_*` no build do web                            | `ARG` no `apps/web/Dockerfile:14-19`                                                                                      |
| M2-02         | Pagamento aprovado em reserva cancelada/expirada           | reativa ou estorna (`webhooks.routes.ts:203-217`)                                                                         |
| M2-05 (parte) | Valor gravado na reserva                                   | `Booking.amount`, calculado na transação                                                                                  |

**Modelo de preço atual:** `TourPackage.price` é o valor do grupo (1 guia, até 8 pessoas); `amount = price + extraGuidePrice × (guias − 1)`, com `guias = ceil(pax/8)`. Toda reserva ocupa o horário inteiro. Não existe campo de taxa da plataforma.

## 5. Regra de execução de cada item

1. Escrever o teste que reproduz o defeito e vê-lo falhar.
2. Corrigir só o necessário.
3. Ver o teste passar e rodar a suíte do app tocado.
4. Ao fim do grupo, parar para o dono testar e commitar.

**Testes de corrida precisam de banco real.** Os testes da API mockam o Prisma, então `FOR UPDATE` e guardas de `updateMany` não são exercitados. Decisão de quem escreveu o spec (não do dono): **um** arquivo de teste de integração contra o Postgres do `docker-compose.yml`, com script próprio fora do `pnpm test` padrão, usado pelos itens G2-03 e G2-04. Como montar fica a cargo de quem executa.

## 6. Marco 0 — ação do dono, fora do código

- **M0-01 Rotacionar a senha do Postgres no Railway.** A connection string está no commit `2241f18` (`query-db.mjs`), alcançável a partir de `main`. Depois: conferir se o repositório é público e ativar secret scanning. Reescrever o histórico é opcional e vem depois da rotação.
- **M0-03 Zerar os dados de teste e cadastrar o conteúdo de lançamento** (decisão do dono em 2026-12-02). Não há operadoras nem guias reais: todos os dados atuais são de teste e serão apagados, e entram os destinos e roteiros pesquisados. Consequências: M0-02 e as conferências de tenants em produção (seção 11, item 2) deixam de ser necessárias depois da limpeza, e a migration de dados do G3-01 só é necessária se a limpeza ainda não tiver acontecido quando o grupo 3 for entregue. Como limpar e como carregar o conteúdo (lista de destinos e roteiros, quem é o guia ou operadora de cada um) precisa de definição própria antes de ser executado.
- **M0-02 Confirmar a migration `20261127000000_group_pricing`.** A linha 10 faz `UPDATE "TourPackage" SET capacity = 8` sem `WHERE` e a linha 9 faz o mesmo em todo horário sem reserva. Se já rodou em produção e algum roteiro tinha outra capacidade de propósito, o valor antigo só volta por backup.

## 7. Marco 1 — Apresentação (até 2026-12-24)

Caminhos relativos a `apps/api/src/` (API) e `apps/web/` (web). Os grupos são independentes entre si, salvo o grupo 6, que fecha o marco. Ordem sugerida: 1, 2, 3, 5, 4, 6 (o grupo 4 depende da conferência do Railway pelo dono, G4-00).

### Grupo 1 — Pagar e ver a confirmação

**G1-01 Checkout deixa de avisar que o PIX foi pago**

- Arquivos: `src/components/ui/CheckoutClient.tsx:97-101,141-146` (consulta a cada 5 s e ignora erro); `modules/bookings/routes/admin.route.ts:30-35` (60 consultas por 15 min por IP).
- Defeito: depois de cerca de 5 minutos a API responde 429 e a tela para de atualizar em silêncio; quem paga depois disso não vê a confirmação.
- Fix: o limite da rota passa a comportar o polling de uma reserva até o PIX vencer, e o checkout mostra aviso com botão de atualizar quando a consulta falha, em vez de engolir o erro. Intervalo de polling e número do limite ficam a cargo de quem executa.
- Teste: API aceita o número de consultas de uma sessão de checkout completa; componente mostra o aviso quando recebe 429.

**G1-02 PIX e reserva vencem no mesmo instante, abaixo do mínimo do MP**

- Arquivos: `shared/env.ts:35` (padrão 30 min), `modules/bookings/booking.service.ts:75`, `services/payment.service.ts:65`, `modules/bookings/routes/repay.route.ts:106`.
- Defeito: `expiresAt` é calculado antes da transação e da chamada ao MP, então chega ao MP com menos de 30 minutos (mínimo do MP), e a reserva expira no mesmo instante do PIX.
- Fix: a data de expiração enviada ao MP é calculada no momento da chamada com o prazo cheio; a reserva expira alguns minutos depois do PIX. Tamanho da margem a cargo de quem executa.
- Teste: a expiração enviada ao MP é de pelo menos 30 min a partir da chamada; `booking.expiresAt` é posterior a ela. Conferir no sandbox (G6-02).

**G1-03 Webhook confirma sem conferir qual pagamento e quanto**

- Arquivo: `modules/webhooks/webhooks.routes.ts:194-200` (PENDING → CONFIRMED) e `:174` (EXPIRED → CONFIRMED, pago tarde).
- Defeito: nenhum dos dois ramos exige `payment.id === booking.paymentId` nem compara `transaction_amount` e `currency_id` com `booking.amount`.
- Fix (decisão de quem escreveu o spec): nos dois ramos, só confirma se o pagamento é o atual da reserva, em BRL e com o valor gravado. Um `approved` que não passa na conferência (pagamento antigo depois de um repagamento, valor ou moeda divergente) é **estornado na hora** pelo caminho que o webhook já usa para pagamento em dobro, com Sentry e `auditLog`. O turista nunca fica com pagamento aprovado sem reserva e sem estorno.
- Teste: `approved` com valor menor → reserva continua PENDING e o estorno é chamado; `approved` de um `paymentId` que não é o atual → estorno chamado, reserva não muda; mesmo caso com reserva EXPIRED.

**G1-04 Segundo clique em "reservar" esconde o sucesso do primeiro**

- Arquivos: `src/components/ui/BookingForm.tsx:131-133`, `app/api/[slug]/bookings/route.ts:19-23`; a API já aceita a chave (`bookings/routes/create.route.ts:146`).
- Fix: o formulário gera uma `Idempotency-Key` por tentativa e o handler do web a repassa.
- Teste: duas submissões com a mesma chave devolvem a mesma reserva.

### Grupo 2 — Cancelar sem travar nem deixar reserva órfã

**G2-01 Reserva confirmada à mão não pode mais ser cancelada**

- Arquivos: `modules/bookings/routes/admin.route.ts:205-208`, `modules/bookings/cancel-booking.ts:30-40`.
- Defeito: a confirmação manual mantém o `paymentId` do PIX não pago. Qualquer cancelamento posterior tenta estornar esse pagamento, falha com 502 e mantém a reserva. Isso também trava cancelar o horário, arquivar ou despublicar o roteiro e a saída do guia (`cancel-future-slots.ts:46-50`). Que o MP rejeita o estorno de pagamento não aprovado é inferência; confirmar no sandbox.
- Fix (decisão de quem escreveu o spec): a confirmação manual primeiro cancela o PIX pendente no MP.
  - Cancelou: limpa o `paymentId` da reserva, confirma e grava `auditLog` com quem confirmou e o `paymentId` antigo. Como o PIX está cancelado, não há pagamento tardio possível e o webhook não muda.
  - Não cancelou: consulta o pagamento no MP. Se está aprovado, confirma mantendo o `paymentId` (é uma reserva paga, e o cancelamento futuro estorna). Em qualquer outro caso, não confirma e devolve erro pedindo nova tentativa.
  - O cancelamento só estorna quando há `paymentId`.
- Teste: confirmar à mão e cancelar → reserva CANCELLED, vaga liberada, `refundPayment` não chamado; cancelamento do PIX falha e o pagamento está aprovado → confirma mantendo o `paymentId`; falha e não está aprovado → reserva continua PENDING.

**G2-02 Bloquear um dia ignora horários já reservados**

- Arquivo: `modules/packages/routes/slots.route.ts:447-479`.
- Defeito: a rota busca só horários `OPEN`. No modelo atual todo horário com reserva é `FULL`, então a checagem de "há reservas" nunca dispara: o guia recebe sucesso e o passeio reservado segue ativo sem aviso. O `updateMany` também não tem guarda.
- Fix: a busca inclui horários `FULL` do período; havendo reserva ativa, recusa com a lista dos horários, como a rota já pretendia. O `updateMany` ganha `where` com `status: 'OPEN'` e `booked: 0`.
- Teste: dia com um horário reservado → erro listando o horário, nada bloqueado.

**G2-03 Corrida ao arquivar ou despublicar roteiro**

- Arquivo: `modules/bookings/cancel-future-slots.ts:20-78`.
- Defeito: lê os horários, cancela as reservas uma a uma (com chamadas ao MP) e só no fim marca os horários como cancelados. Uma reserva criada no intervalo fica PENDING em horário cancelado e, se paga, é confirmada sem estorno.
- Fix: seguir a ordem que a exclusão de horário já usa (`slots.route.ts:658-680`): fechar os horários primeiro, depois cancelar as reservas que restarem. Para a ação poder ser repetida depois de uma falha de estorno, a função passa a incluir também horários futuros já CANCELLED que ainda tenham reserva ativa, e uma falha não interrompe o laço: ela tenta todas as reservas e só no fim devolve erro com as pendentes. A ação de quem chamou (arquivar, despublicar, saída do guia, aprovação de pedido) continua não se completando enquanto houver pendência, como hoje.
- Teste (integração, banco real): reserva criada durante o cancelamento em massa é recusada ou cancelada, nunca fica ativa; primeira chamada com um estorno falhando cancela as demais e devolve erro, segunda chamada conclui.

**G2-04 Horário cancelado com reserva paga ativa quando o estorno falha**

- Arquivo: `modules/packages/routes/slots.route.ts:648,659-680`.
- Defeito: o horário vira CANCELLED antes do laço de cancelamentos. Se um estorno falha, a rota aborta e repetir devolve "Slot já cancelado".
- Fix: a rota aceita ser repetida em horário já cancelado que ainda tenha reserva ativa, e termina o que faltou.
- Teste (integração): primeira chamada falha no estorno, segunda conclui.

**G2-05 Link de cancelamento do e-mail morre antes do prazo prometido**

- Arquivos: `modules/bookings/booking.service.ts:183` (token vence 48h após a criação), `routes/cancel.route.ts:62-64`, `emails/booking-created-email.ts:42` ("até 24h antes").
- Fix: o token vale enquanto o cancelamento pelo turista for permitido. **Depende da decisão D2** (seção 10) para o texto e o prazo; até lá, o token passa a valer até o início do passeio e o texto do e-mail não muda.
- Teste: token de reserva criada há 5 dias, passeio daqui a 3 → cancela.

### Grupo 3 — Guia e operadora

**G3-01 Guia autônomo não recebe reservas**

- Arquivos: `modules/guide-signup/guide-signup.routes.ts:145-149` (cria o tenant `independente` com o padrão PENDING), `modules/bookings/routes/create.route.ts:142-144` (reserva exige tenant APPROVED).
- Fix: criar com `approvalStatus: 'APPROVED'`. O tenant só é criado quando ainda não existe, então o registro que já está no banco não muda sozinho: o item inclui uma migration de dados que aprova o tenant de slug `independente` (`UPDATE` com `WHERE` no slug, sem efeito se já estiver aprovado).
- Teste: cadastro de guia autônomo → tenant aprovado.
- Ordem: este item entra antes do G3-02, senão os roteiros de guias autônomos somem da busca.

**G3-02 Operadora não aprovada publica e aparece na busca**

- Arquivos: `modules/packages/routes/crud.route.ts:388-394`, `routes/search.route.ts:59-61`, `routes/public.route.ts:119-123`, `modules/tenants/tenants.routes.ts:173,183`.
- Fix: publicar exige tenant APPROVED; listagens públicas filtram por tenant APPROVED.
- Teste: roteiro de tenant PENDING não aparece na busca; publicar devolve erro.
- Efeito esperado: roteiros já publicados de operadoras ainda PENDING ou REJECTED deixam de aparecer. Como os dados atuais são de teste e serão zerados (M0-03), não há conferência prévia a fazer; as operadoras do conteúdo de lançamento precisam ser cadastradas como aprovadas.
- Não decide a regra de aprovação roteiro a roteiro (decisão D3).

**G3-03 `/minha-conta` sem sessão redireciona para endereço errado**

- Arquivo: `middleware.ts:118-134,174`.
- Defeito: `/minha-conta` gera `//login?...` (outro host) e `/minha-conta/viagens` gera `/minha-conta/login`.
- Fix: tratar `/minha-conta` no grupo que vai para `/login?callbackUrl=`; slug vazio nunca gera `//login`.
- Teste: unidade do middleware para os dois caminhos.

**G3-04 Painel de disponibilidade mostra horário noturno no dia seguinte**

- Arquivo: `app/[slug]/(painel)/painel/disponibilidade/page.tsx:158,166,315,318`.
- Defeito: agrupa por prefixo do ISO em UTC; horário depois das 21h de São Paulo cai no dia seguinte.
- Fix: agrupar pela data em `America/Sao_Paulo`. O relatório (`reports.routes.ts:45-48`) fica para o grupo 12.
- Teste: horário das 22h aparece no dia certo.

### Grupo 4 — Deploy reproduzível

**G4-00 Ponto de parada: conferência do Railway pelo dono.** O grupo não começa sem estas respostas, porque o repositório tem duas configurações em conflito (`apps/api/railway.json` aponta para `apps/api/Dockerfile`; `apps/api/railway.toml` aponta para o `Dockerfile` da raiz):

- qual configuração e qual Dockerfile cada serviço usa de fato;
- se o `preDeployCommand` roda (log do último deploy mostra `prisma migrate deploy`?);
- se push em `main` dispara deploy automático. Se sim, o commit do G4-02 e a troca de Root Directory no painel acontecem juntos;
- se `INTERNAL_PROXY_SECRET` (API e web) e `SENTRY_DSN` já estão definidos em produção. Sem eles, G4-05 e G5-01 impedem a API de subir; o dono define as variáveis antes de commitar esses dois itens.

Se a produção usa o Dockerfile da raiz, G4-02 e G4-03 passam a incluir a troca para `apps/api/Dockerfile`.

**G4-01 Dependências com falhas críticas** — `next` ≥16.4.1, `next-auth` ≥4.24.15, `@fastify/jwt` (para `fast-jwt` ≥6.3.1), `maplibre-gl` ≥5.24.1, `fastify` ≥5.12.2, `zod` ≥4.6.6, `sharp` ≥0.35.5, `@fastify/multipart` (para `@fastify/busboy` ≥3.2.1). Confirmar as versões-alvo com `pnpm audit --prod` no dia. Um pacote por vez, com build e testes entre cada um. Critério: zero críticas e zero altas em dependência direta de runtime.

**G4-02 Build de produção sem lockfile** — `apps/api/Dockerfile:6-8`, `apps/web/Dockerfile:6-8`. Contexto de build na raiz, copiar `pnpm-lock.yaml`, `pnpm install --frozen-lockfile --filter`. Exige ajustar Root Directory/`dockerfilePath` no Railway (ação do dono, junto com G4-04).

**G4-03 Migration no comando de início** — `apps/api/Dockerfile:29`, `apps/api/railway.json:8-9`. Migration só no `preDeployCommand`; `CMD ["node","dist/app.js"]`. Antes, o dono confere no log do último deploy se o pre-deploy roda (seção 11).

**G4-04 Uma configuração de deploy por serviço** — remover `apps/api/railway.toml`, `apps/api/Procfile`, `apps/api/nixpacks.toml` e o `Dockerfile` da raiz, depois de confirmar no painel qual está em uso.

**G4-05 Segredo do proxy interno obrigatório em produção** — `shared/env.ts:26`. Sem `INTERNAL_PROXY_SECRET`, todo o tráfego do web cai num balde único de rate limit. Exigir no `superRefine` de produção. Teste: `validateEnv` falha em produção sem a variável.

### Grupo 5 — Saber quando algo falha

**G5-01 Sentry obrigatório em produção** — `shared/env.ts:37-55`. `SENTRY_DSN` exigido em produção (e incluído no schema).

**G5-02 Erros 4xx viram 500** — `app.ts:222-240`, `:132-136`. Respeitar `err.statusCode < 500` (responde com o status, `log.warn`, sem Sentry). Teste no app real: JSON malformado → 400; estouro do rate limit global → 429.

**G5-03 Falha de pagamento não chega ao Sentry** — `services/payment.service.ts:100-113`. `Sentry.captureException` com `bookingId` na falha de criação de PIX, e contador incrementado.

**G5-04 Código de troca de e-mail no stdout** — `modules/account/account.routes.ts:223-226`. Só fora de produção, via `request.log`.

**G5-05 Jobs falham em silêncio** — `modules/bookings/expiry.job.ts:16-22`, `modules/notifications/digest.job.ts:13-92`. `onTick` com `try/catch` e `Sentry.captureException`. Teste: `findMany` rejeita → job não derruba o processo e reporta.

**G5-06 Monitor de uptime externo** (ação do dono): `/health` da API e home do web, e alerta de erro no Sentry.

### Grupo 6 — Fecho do marco

**G6-01 Lint do web vermelho** — 25 erros (`pnpm -C apps/web run lint`). Corrigir sem mudar comportamento.

**G6-02 Roteiro de verificação manual em sandbox:** cadastrar guia → aprovar → criar roteiro e horário → reservar → ver QR → pagar no sandbox → reserva confirma na tela → consultar → cancelar e ver o estorno → repagar uma expirada → confirmar à mão e cancelar. Registrar o resultado de cada passo, incluindo a sequência real de webhooks do MP.

- Entrega: o roteiro escrito, passo a passo, com o que observar em cada um. Quem roda é o dono, em ambiente local com túnel público para o webhook e credenciais `TEST-` do MP (o executor não faz chamadas ao MP), com o executor acompanhando e registrando.
- Dois pontos deste spec são inferência e só o sandbox confirma: o MP rejeita estorno de pagamento não aprovado (G2-01) e o mínimo de 30 min do PIX (G1-02). Se o sandbox contradisser um deles, a correção vira uma task nova neste grupo, com teste próprio.

## 8. Marco 2 — Lançamento (antes de dinheiro real)

Mesma regra de execução. Cada grupo é detalhado em tasks com arquivo e linha quando chegar a sua vez; aqui fica o que cada um precisa entregar. IDs entre parênteses são os da auditoria.

### Grupo 7 — Dinheiro

- **G7-01 Regra de reembolso no código e nos termos** (PAG-B2). Hoje o estorno é sempre de 100% e `app/termos/page.tsx:56-62` promete 100/80/50%. **Bloqueado pela decisão D2.**
- **G7-02 Estado e nova tentativa do estorno** (PAG-B2): estado do reembolso gravado na reserva; falha deixa pendência visível para a equipe e é tentada de novo.
- **G7-03 Reconciliar antes de expirar** (PAG-B5): `expiry.job.ts` consulta o pagamento no MP; se aprovado, confirma em vez de expirar.
- **G7-04 `refunded` e `charged_back` no webhook** (PAG-A1): reserva sai de CONFIRMED, vaga liberada, alerta.
- **G7-05 Webhook do MP** (PAG-A5, PAG-A6): `notification_url` por env; validar no sandbox o formato do `ts` da assinatura e o `data.id` da query.
- **G7-06 Repagamento** (PAG-A3, NEG-A3): travar a vaga antes de criar o PIX; conferir o CPF informado contra o da reserva.
- **G7-07 Chamadas ao MP** (PAG-M3, PAG-L2): timeout em cancelamento e estorno; não repetir em erro 4xx.
- **G7-08 Taxa da plataforma na reserva:** campos de valor do guia, taxa e total; exibição do preço total ao turista. **Bloqueado pela decisão D1.**

### Grupo 8 — Conta e dados pessoais

- **G8-01 Export e exclusão por `userId`** (SEG-A2); exclusão pede senha. Verificação de e-mail só marca o e-mail como verificado e não bloqueia login nem reserva (decisão de quem escreveu o spec).
- **G8-02 Consentimento LGPD** nos formulários de reserva e cadastro (SEG-M4).
- **G8-03 Respostas sem campos sensíveis** (SEG-M9): confirmação manual e lista de guias não devolvem `cancelToken`, `idempotencyKey` nem `qrCode`.
- **G8-04 Cancelar pela área logada** (NEG-B5).
- **G8-05 Cabeçalhos de segurança do web** (SEG-M2) e PostHog sem query string na URL (SEG-M1).

### Grupo 9 — Depois do passeio

- **G9-01 Estados pós-partida** (NEG-A6): nada grava COMPLETED, CHECKED_IN ou NO_SHOW, e `POST /me/reviews` exige COMPLETED. Entregar a transição para COMPLETED depois do passeio. Check-in e no-show dependem da regra de reembolso (D2) e do repasse.

### Grupo 10 — Operação

- **G10-01 Trilha de auditoria** (OBS-A2): `actorId` e `tenantId` em coluna; registrar confirmação e cancelamento manuais, horários, expiração e rejeição de operadora.
- **G10-02 CI e deploy** (INF-A2): deploy espera o CI; lint e testes do web no CI; `pnpm audit --prod` no CI.
- **G10-03 Staging e credenciais** (INF-A5): recusar token `TEST-` do MP com `NODE_ENV=production`; ambiente de staging (ação do dono).
- **G10-04 Backup e rollback** (INF-A6): backup ativo (dono) e runbook de rollback de deploy e de migration.
- **G10-05 Migrations** (INF-A4): `prisma migrate status` em produção antes do próximo deploy.
- **G10-06 Avisos ao cliente** (NEG-M3, NEG-M4): e-mail quando a equipe cancela ou confirma e quando um horário é cancelado; bloquear cancelamento depois do passeio.
- **G10-07 Runbooks** (OBS-M8): "pagou e não confirmou", "webhook parado".

### Grupo 11 — Regras de roteiros

**Bloqueado pela decisão D3.** Já identificado, independente da decisão: a aprovação de um pedido de publicação não confere se o guia continua aprovado nem se o roteiro continua ativo (`package-requests/package-requests.service.ts:169-231`).

### Grupo 12 — Restante

Médios e baixos que persistem (lista por ID na auditoria e nos relatórios de revalidação), triados com o dono no início do grupo e divididos em subgrupos por área.

## 9. Repasse ao guia — fora deste spec

Regras já decididas pelo dono, para o spec próprio:

- o guia define o preço e recebe esse valor inteiro; a taxa da plataforma é somada por cima e paga pelo turista;
- provável repasse em duas metades (a combinar com os guias): a primeira só depois que o prazo de arrependimento passa, a segunda no momento do passeio.

**Atualização de 2026-12-05:** o documento "Estrutura do CAPI — Jurídica, Financeira e Operacional" (dezembro de 2026) recomenda outra coisa nos dois pontos: split de pagamento com conta do guia no Mercado Pago obrigatória no cadastro, e repasse integral depois do passeio (D+1 ou D+2), deixando o modelo em duas metades só para guia com custo antecipado. As duas regras acima ficam pendentes de confirmação do dono. A comparação completa com o código e a ordem de trabalho estão em `docs/superpowers/2026-12-05-alinhamento-estrutura-juridica.md`.

**Resposta do dono, 2026-12-05:** conta do Mercado Pago não será obrigatória para o guia; repasse integral depois do fim do passeio, liberado por check-in com código do turista; taxa de 5% ou 7% cobrada por cima do preço do guia (o guia recebe sempre o preço que anunciou). Opções de repasse, política de cancelamento e punição propostas estão nas seções 4.1 a 4.7 do documento de alinhamento.

Dependências externas antes de desenhar: resposta do comercial do Mercado Pago (Payouts; split com PIX) e parecer de advogado sobre o enquadramento no Banco Central de receber o valor integral e repassar.

## 10. Decisões em aberto (dono)

Nenhuma bloqueia os grupos 1 a 6.

**D1 — Taxa da plataforma.** Proposta: 10% por cima do preço do guia, paga pelo turista. Resposta do dono em 2026-12-02: ainda não. Bloqueia G7-08. Enquanto não houver decisão, o turista paga exatamente o preço do guia.

**D2 — Regra de reembolso.** A decidir. Bloqueia G7-01 e o texto de G2-05. Opções:

| Opção        | Regra                                                                                                                                | Observação                                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| A (proposta) | Grátis até 24h antes, com 100%; depois disso e em não comparecimento, sem devolução; 100% sempre que o guia ou a plataforma cancelar | Alinhada ao padrão de mercado pesquisado; coincide com o corte de reserva de 24h que o código já usa; estorno total é o que já existe |
| B            | Manter os termos atuais (100/80/50% por prazo)                                                                                       | Exige implementar estorno parcial                                                                                                     |
| C            | Manter o código atual (100% sempre, até o início do passeio)                                                                         | Só exige corrigir os termos; não protege o guia de cancelamento em cima da hora                                                       |

Em qualquer opção vale o direito de arrependimento de 7 dias do CDC para compra online; como ele se aplica a passeio com data marcada é pergunta para o advogado.

**D3 — Aprovação de roteiros.** O dono está revisando o fluxo. Código hoje: guia precisa de aprovação da equipe da plataforma (SUPER_ADMIN/PLATFORM_ADMIN) para publicar, despublicar, arquivar e alterar nome, descrição ou preço de roteiro no ar; admin da operadora publica direto; datas, fotos, duração e dificuldade valem na hora. Decisão de 2026-12-01 a reconciliar: "operadora verificada publica sem aprovação, salvo violação das regras". Bloqueia o grupo 11.

## 11. A conferir fora do código (dono)

1. Railway: qual config e Dockerfile a API usa; log do último pre-deploy (`prisma migrate deploy` rodou?); variáveis de build do web; backups do Postgres; número de réplicas.
2. Produção: `approvalStatus` dos tenants reais, incluindo `independente`, e quais operadoras não aprovadas têm roteiro publicado (antes do grupo 3); se o seed rodou com as senhas padrão; capacidade dos roteiros depois da migration `group_pricing`.
3. Mercado Pago: URL de webhook e tópico `payment` cadastrados; credenciais de produção.

## 12. O que fica a cargo de quem executa

- Como montar o teste de integração com banco real (seção 5).
- Números de rate limit, intervalo de polling e margem de expiração (G1-01, G1-02).
- Códigos HTTP e mensagens de erro, seguindo o padrão do módulo tocado.
- Ordem dentro de um grupo quando um item destravar outro.
