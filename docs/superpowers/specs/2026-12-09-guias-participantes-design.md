# Guias participantes, agenda por guia e ⓘ dos números — desenho

**Data:** 2026-12-09
**Estado:** ✅ **implementado em 09/12/2026** (feature completa; plano em `docs/superpowers/plans/2026-12-09-guias-participantes.md`). Desenho **aprovado pelo dono em 09/12/2026**. As três perguntas da seção 7 foram respondidas "sim" (R2 vale; textos dos ⓘ da seção 5.4 como propostos; campo Fim sai). Itens marcados ❓ abaixo ficam valendo como recomendados.
**Origem:** teste do guia João no celular (09/12, 00:59–01:04) — prints no WhatsApp — e respostas do dono em 09/12.

---

## 1. O que o João relatou

1. Cadastrou-se como guia, foi em **Meus roteiros** e só viu "Criar roteiro": **não aparecem os roteiros já cadastrados** para ele participar.
2. Na **Agenda → Novo horário**, o campo **Roteiro** vem vazio ("Sem opções") sem explicar o porquê, e aparece um campo **Guia** ("Nenhum guia qualificado para este roteiro") que não faz sentido: o guia logado é ele mesmo.
3. **"Guias neste horário"** confundiu: ele entendeu como "máximo de pessoas aceitas neste horário".

## 2. Decisões do dono (09/12)

- ✅ **Catálogo aberto:** todo roteiro cadastrado por qualquer agência ou guia fica disponível para qualquer guia **pedir para participar**; só precisa ser aceito (o fluxo de pedido e aceite já existe: `PackageGuide`, decidido pela equipe ou pelo tenant dono).
- ✅ **Agenda por guia:** o guia aceito abre os **próprios** horários no roteiro, de acordo com a agenda **dele**. O guia X no roteiro 2 do guia Y não tem nada a ver com a agenda de Y; cada um tem a sua.
- ✅ **Dono perde a visão das reservas dos outros guias:** Y (CONDUTOR dono) deixa de ver/mexer nas reservas feitas nos horários de X.
- ✅ No formulário de horário, o campo **Guia some para o guia** (ele é escalado automaticamente).
- ✅ Agenda sem roteiro mostra **aviso** com os caminhos (criar roteiro / participar de um existente).
- ✅ "Guias neste horário" vira **"Tamanho do grupo"** com opções "Até 8 pessoas (1 guia)", "Até 16 pessoas (2 guias)"…
- ✅ **Botão ⓘ** explicando quantidades e números **em todo lugar onde puder haver dúvida**.

## 3. Pesquisa de mercado (resumo)

Fonte: pesquisa de 09/12 (links no fim). **[E]** = evidência, **[I]** = inferência.

- **Withlocals "Originals"** é o modelo mais próximo [E]: a plataforma/dono define título, roteiro, fotos e **preço travado**; vários anfitriões oferecem o mesmo roteiro; **cada reserva é de um único anfitrião**; cada um controla **a própria disponibilidade**; quem sai só se remove, os demais continuam.
- **Civitatis** [E]: vários fornecedores na mesma atividade, preço público único, um "fornecedor principal" escolhido por score (disponibilidade, preço, confiabilidade, avaliações).
- **Airbnb Experiences** [E]: modelo de **equipe** (anfitrião principal + coanfitriões, calendário único) — e as avaliações vão só para o principal, crítica conhecida.
- **Viator/GetYourGuide** [E/I]: capacidade é "vagas por horário"; "guias por saída" só aparece como _recurso_ em sistemas de reserva (FareHarbor, Bókun).
- Riscos citados no setor: guerra de preço, qualidade inconsistente afetando a nota do roteiro, quem responde pelo estorno, atribuição de avaliações.

**O que isso confirma no nosso desenho:** preço único do dono (já é assim — o guia participante não edita o roteiro), reserva de um guia só (já é assim — `DepartureSlot.guideId`), agenda independente por guia (é o que vamos fazer), avaliação vai para o guia do horário (já é assim — `review-guide.ts` prioriza `slot.guideId`). Rótulo de capacidade em **pessoas**, não em guias (motivo da troca para "Tamanho do grupo").

## 4. Viabilidade e riscos (análise do código)

**Viável, risco médio, concentrado em autorização.** O modelo já tem o que precisa: `DepartureSlot.guideId`, `PackageGuide` (ACCEPTED), `assertGuideAssignable` (aceita membro aceito de qualquer tenant) e `assertGuideFree` (conflito de agenda do guia em **todos** os roteiros e tenants). O trabalho é espalhado por ~10 pontos.

Fatos verificados:

- Hoje o CONDUTOR só abre horário no roteiro em que é `conductorId` (`canEditPackage`, `shared/auth/edit-permissions.ts:25`).
- `canEditPackage` também protege a edição do roteiro (`crud.route.ts`, `edit.routes.ts`, `package-requests.routes.ts`) — **não pode ser afrouxado**; a regra nova é separada e vale só para horários.
- Mercado Pago tem **uma credencial da plataforma** (`MP_ACCESS_TOKEN`): estorno disparado por guia de outro tenant não tem problema de credencial.
- `Payout` já é por `guideId`; lógica de repasse ainda não existe.

Riscos e como o desenho os trata:

| #   | Risco                                                                                               | Tratamento                                                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **IDOR**: participante editar, fechar ou bloquear horário de outro guia (PATCH, DELETE, block)      | toda rota de horário filtra por guia para CONDUTOR; teste de IDOR em cada uma                                                                       |
| R2  | Participante abrir horário em roteiro rascunho, oculto, de tenant não aprovado ou destino arquivado | ❓ exigir roteiro publicado + ativo + tenant aprovado + destino não arquivado para quem **não** é dono                                              |
| R3  | Aceite revogado (guia saiu/removido) continuar dando acesso                                         | aceite checado no banco **a cada chamada**, nunca pelo token; saída já fecha as datas futuras (`cancelFutureSlots`)                                 |
| R4  | Reservas de outro tenant: hoje `guides/me/bookings`, confirmar e cancelar barram pelo tenant        | guia do horário passa a ver/confirmar/cancelar as reservas **dos horários dele** em qualquer tenant; dados já filtrados (sem CPF, telefone, tokens) |
| R5  | Dono CONDUTOR receber notificação/depoimento de reserva de outro guia                               | notificação vai para o guia do horário; dono só nos horários dele ou legados sem guia                                                               |
| R6  | Lista "todos os roteiros" enorme e pesada                                                           | API paginada (12 por página), busca por nome e filtro por destino, estado do vínculo vindo junto (um fetch)                                         |
| R7  | Preço exposto a guia não aprovado / antes do lançamento                                             | catálogo só manda preço para guia aprovado (mesma regra de `/guides/me/memberships`)                                                                |
| R8  | Overbooking                                                                                         | sem risco novo: conflito por guia já cobre todos os roteiros; dois guias no mesmo horário são horários distintos com lock próprio                   |

## 5. Regras

### 5.1 Quem mexe em horários

Função nova `slotAccess(user, pkg)` (em `shared/auth/`), usada **só** pelas rotas de horário:

- **ADMIN do tenant dono / equipe da plataforma:** acesso total aos horários do roteiro (como hoje).
- **CONDUTOR dono** (`pkg.conductorId === user.sub`): horários em que **ele** é o guia + legados sem guia (`guideId null`).
- **CONDUTOR participante:** `PackageGuide` ACCEPTED + guia APPROVED + (❓R2) roteiro publicado e ativo, tenant aprovado, destino não arquivado → só os horários em que **ele** é o guia.
- Qualquer outro: 403.

Vale para: criar, criar em lote, listar (`slots/manage`), calendário, editar, bloquear dia, fechar horário, `assignable-guides` (para CONDUTOR devolve só ele mesmo). Guia não aprovado continua sem criar horário.

### 5.2 Reservas e avisos

- Guia vê, confirma e cancela as reservas dos horários em que é o guia, em qualquer tenant. Dono CONDUTOR: só os seus horários e os legados sem guia. ADMIN: tudo do tenant (como hoje).
- Painel inicial (dashboard) do guia: mesmo escopo.
- Depoimento (`guides.routes.ts` ~l.510): se o horário tem guia, só esse guia.
- Notificação de reserva: guia do horário + admins do tenant; dono CONDUTOR só quando o horário é dele ou não tem guia.

### 5.3 Telas

**Meus roteiros** (painel do guia), três blocos:

1. **Meus roteiros** — os que ele criou (como hoje).
2. **Roteiros em que você participa** — aceitos em roteiros de outros donos (nome, foto, agência/destino, atalho "Abrir horários").
3. **Participar de outros roteiros** — todos os publicados de outros donos: busca por nome, filtro por destino, 12 por página; cada card com o estado (Pedir para participar / Pedido enviado / Recusado — pedir de novo). Pedidos pendentes aparecem aqui com o estado. Preço só para guia aprovado; não aprovado vê "Disponível após verificação" (como no `PackageJoinButton`).

Estado vazio de "Meus roteiros" passa a citar os dois caminhos.

**Agenda:**

- Lista roteiros próprios + aceitos, cada um com a agência dona (as chamadas usam o slug do tenant **do roteiro**).
- Sem roteiro: aviso "Você ainda não tem roteiros para abrir horários" com **Criar roteiro** e **Participar de um roteiro**. Guia não aprovado: aviso de "aguardando verificação".
- CONDUTOR: sem campo Guia. ADMIN/equipe: campo Guia como hoje.
- **Tamanho do grupo** (valor continua sendo `maxGuides` 1–5): "Até 8 pessoas (1 guia)" … "Até 40 pessoas (5 guias)".
- Campo **Fim**: **verificado — é obrigatório na tela mas nunca é enviado à API** (`disponibilidade/page.tsx` monta o corpo só com `startsAt`, `maxGuides`, `guideId`; a API ocupa a agenda pela duração do roteiro + intervalo). ❓ Recomendado: **tirar o campo**; o ⓘ de "Início" explica quanto tempo fica ocupado.
- API: no horário unitário, `guideId` passa a ser opcional para CONDUTOR (escala a si mesmo), como já é no lote.

### 5.4 ⓘ (informação ao toque)

Componente novo `InfoTip` no design system (`capi`): botão (i) com alvo de toque ≥ 44px, `aria-expanded`, abre **ao toque** um texto inline (não tooltip de hover — iPhone), fecha ao tocar de novo, Esc ou fora. Fica **ao lado** do rótulo, não dentro do `<label>` (não abre o select nativo). Prop opcional `info` em `Input`/`Select`/`Textarea`. Reaproveitado depois pelo ⓘ dos níveis de idioma (grupo 4 do plano de 18/12).

Regra contra redundância: **hint fixo curto** (uma linha) + **ⓘ com o detalhe**; a mesma frase nunca aparece nos dois.

Onde entra (textos propostos, ❓ dono revisa):

| Onde                                                        | Campo                                                              | Texto do ⓘ                                                                                                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agenda — novo horário                                       | Tamanho do grupo                                                   | Cada guia atende até 8 pessoas. Escolha quantas pessoas você aceita neste horário; acima de 8 você precisa de colegas da sua agência como guias extras.             |
| Agenda — novo horário                                       | Início                                                             | Hora em que o passeio começa. Sua agenda fica ocupada pela duração do roteiro mais o intervalo, então não dá para abrir outro horário em cima.                      |
| Agenda — lista/legenda                                      | Livre · até N / Reservado · N pessoas · N guias / Lotado / Fechado | "Até N pessoas" = guias × 8. "Reservado" mostra quantas pessoas já reservaram e quantos guias o grupo precisa. Lotado = sem vagas. Fechado = você fechou o horário. |
| Roteiro — criar/editar (painel, edição inline, super-admin) | Valor do grupo (R$)                                                | Preço total do passeio para 1 guia e até 8 pessoas — não é por pessoa. Grupo menor paga o mesmo valor.                                                              |
| idem                                                        | Acréscimo por guia extra (R$)                                      | Somado ao valor do grupo a cada 8 pessoas a mais. Ex.: 12 pessoas = 2 guias = valor do grupo + 1 acréscimo. Em branco = o roteiro não aceita mais de 8.             |
| idem                                                        | Duração (horas)                                                    | Tempo do passeio em horas inteiras. Aparece para o turista e ocupa a sua agenda por esse tempo.                                                                     |
| Meus roteiros (cards)                                       | R$ X /grupo                                                        | Valor por grupo de até 8 pessoas, não por pessoa. (o "até {capacity}" sai: capacidade não é mais editável)                                                          |
| Participar de roteiros                                      | Valor: R$ X + R$ Y por guia extra                                  | Valor que o turista paga por grupo de até 8 pessoas; Y é o acréscimo por guia extra. O preço é definido por quem criou o roteiro.                                   |
| Reserva (turista)                                           | Número de pessoas                                                  | Conte todos que vão no passeio. Cada guia leva até 8 pessoas; acima disso entra mais um guia e o acréscimo.                                                         |
| Reserva (turista)                                           | Resumo "N pessoas · N guias", "Valor do grupo", "Guia extra × N"   | O valor do grupo cobre até 8 pessoas com 1 guia; cada guia extra soma o acréscimo mostrado.                                                                         |
| Página pública do roteiro                                   | + R$ X por guia extra                                              | mesmo texto do acréscimo                                                                                                                                            |

Preço e datas continuam escondidos do público antes de `LANCAMENTO`: o ⓘ só aparece junto de um preço que está sendo mostrado.

## 6. Fora do escopo

- Ordenar guias por score, limite de guias por roteiro, remoção por métricas (pesquisa sugere; fica para depois).
- Métricas agregadas dos outros guias para o dono.
- Repasse ao guia (`Payout`) — continua não implementado.
- Mudar quem aprova pedido de participação (continua a regra atual).

## 7. Perguntas abertas (❓)

1. **R2:** participante só abre horário em roteiro **publicado, ativo, de tenant aprovado e destino não arquivado**? (recomendado: sim)
2. Textos dos ⓘ da seção 5.4 — ok ou ajustar?
3. Campo **Fim** do horário: a API não usa (verificado). Tirar o campo? (recomendado: sim)

## Fontes da pesquisa

- https://helpcenter.withlocals.com/en/articles/633881-multi-host-experiences
- https://helpcenter.withlocals.com/en/articles/633877-setting-your-price
- https://www.civitatis.com/es/proveedores/landing-preguntas-frecuentes
- https://www.airbnb.com/help/article/2684 · https://www.airbnb.com/help/article/2689 · https://www.airbnb.com/help/article/1536
- https://www.toursbylocals.com/travel-blog/most-common-questions
- https://partnerresources.viator.com/travel-commerce/merchant/agebands-pax-mix
- https://getyourguide.supply/articles/use-custom-cut-offs-to-control-your-day-and-boost-bookings
- https://compass.fareharbor.com/guides/articles/overbooking-be-gone-use-fareharbor-resources-to-better-track-your-inventory
- https://www.phocuswire.com/Warning-the-big-challenges-for-anyone-involved-in-P2P-tour-and-activity-marketplaces
