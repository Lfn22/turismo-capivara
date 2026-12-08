# Lançamento de 18/12 e idiomas do guia — desenho

**Data:** 2026-12-08
**Estado:** desenho **aprovado pelo dono em 08/12/2026**, com os textos da seção 8 como propostos. Decisões do dono em 08/12: virada automática pela data (A); esconder o preço também na API; grupos 1 a 3 sobem juntos; guia aprovado logado vê o preço. Nenhum código de produto foi alterado.
**Origem:** anotações do dono de 07/12/2026 (PDF `Notes_261208_095541.pdf`, transcrito na seção 1).
**Relação com outros desenhos:** o desenho de 2026-12-07 (`2026-12-07-abertura-cadastros-design.md`, abertura/contador) continua em stand-by e **não** faz parte deste trabalho.

---

## 1. Transcrição das anotações (07/12/2026)

**Site CAPI**

- Dados para solicitar aos guias (cadastro)
  - Liberar cadastros de guias e acesso ao painel completo, mas com uma ressalva de não aparecer ainda os valores e as datas disponíveis. Estabelecer a data 18/12.
- Inserir roteiros que Dirceu Filho faz fora do Parque
  - Enviar para ele a lista de dados que precisamos dele
  - Perguntar sobre roteiros (valores, pontos, quantidade de pessoas, fotos)
- Inserir no cadastro dos guias as línguas e o nível (básico, intermediário e fluente) e um informativo suspenso indicando como é cada nível (ⓘ)
- Fazer uma simulação de como ficaria o cadastro dos guias no site
- CAMPANHA!!! Correr para botar para rodar
  - Valores para investir

**Contabilidade**

- Falar novamente com Patric
- Fechar com quem propor a melhor proposta
- Marcar reunião para mostrarmos o projeto e os desafios:
  - Natureza jurídica
  - Regime tributário
  - Capital social
  - Razão social e nome fantasia
  - Como será a forma de tributação
  - Se o guia precisará ter MEI (complica)
  - Iremos cobrar uma taxa ao turista em cima do valor do guia
  - Captação de recursos / capital de giro (Sebrae, BNDES)

## 2. Intenção

Abrir a plataforma **agora** para guias e operadoras/agências se cadastrarem e montarem roteiros, preços e agenda no painel, **sem expor preço nem receber dinheiro** enquanto a estrutura fiscal e jurídica não fecha (ver `docs/superpowers/2026-12-05-alinhamento-estrutura-juridica.md`). Em 18/12/2026 os valores e as datas aparecem e as reservas abrem.

### Objetivos

1. **Antes de 18/12:** o site continua divulgando roteiros e guias, mas **sem valores, sem datas disponíveis e sem reservas**.
2. **Já agora:** cadastro de **guias e de operadoras/agências** aberto, com o painel completo (incluindo preço e horários).
3. **A partir de 18/12, 00:00 (São Paulo):** valores e datas aparecem e as reservas abrem, **sozinhos, sem deploy**.
4. **Idiomas no cadastro do guia:** português, inglês e espanhol prontos para escolher, mais idiomas digitados pelo guia; cada idioma com nível básico, intermediário ou fluente, e um ⓘ explicando cada nível.

### Fora do escopo

- **Roteiros do Dirceu Filho:** é coleta de dados. Quando chegarem, usar o script de importação do catálogo (commit `3d451cb`) ou o painel.
- **Simulação do cadastro:** mostrar com o site rodando localmente ou com prints.
- Campanha e itens de contabilidade.
- **Taxa ao turista:** já decidida em R6 do alinhamento jurídico (x + 5% ou 7%), mas só será implementada depois que a contabilidade fechar o percentual e a tributação.

### O que não pode acontecer (anti-objetivos)

- Um preço ou uma data disponível visível antes do lançamento, **inclusive no JSON da API** (DevTools, código-fonte da página, mapa, filtro). Única exceção: o preço do roteiro para guia aprovado e logado (5.3).
- Uma reserva ou cobrança PIX criada antes do lançamento.
- O guia ou a operadora deixarem de ver ou de editar o próprio preço no painel.
- Uma mudança no dia 18 que dependa de alguém lembrar de fazer algo.

## 3. Como o código está hoje (conferido em `d99a2a6`, 08/12)

### Modo "em breve" (commit `14fb4ec`)

Uma única chave controla duas coisas: bloqueia as reservas **e** o cadastro de parceiros.

- API: `EM_BREVE=true` → `apps/api/src/shared/utils/em-breve.ts` (`isEmBreve()`, preHandler `emBreve(message)` que responde 503).
  - Reservas: `bookings/routes/create.route.ts`, `bookings/routes/repay.route.ts`
  - Cadastro de parceiros: `guide-signup/guide-signup.routes.ts` (`POST /auth/register-guide`), `tenants/tenants.routes.ts` (`POST /tenants/signup`)
- Site: `NEXT_PUBLIC_EM_BREVE=true` → `apps/web/src/lib/em-breve.ts`. **`NEXT_PUBLIC_*` é fixada no build** (build arg no `apps/web/Dockerfile`).
  - Cadastro de parceiros: `app/cadastro/guia/page.tsx`, `app/onboarding/page.tsx` (`<EmBreveAviso />`)
  - Datas/reserva: `app/[slug]/(public)/roteiros/[packageId]/page.tsx`, `app/[slug]/(public)/guias/[guideId]/page.tsx`, `app/destinos/[destination-slug]/page.tsx`, `app/destinos/[destination-slug]/guias/[guide-id]/page.tsx`, `app/[slug]/(public)/reservar/page.tsx`, `src/components/ui/SejaOPrimeiro.tsx`

### Cache das páginas públicas

As páginas públicas buscam a API com `next: { revalidate: 300 }` e a home usa `force-dynamic`. Com isso, uma mudança de comportamento na API aparece no site em **até cerca de 5 minutos**, sem deploy.

### Onde o preço aparece hoje (lista a revalidar na implementação)

- Cards: `src/components/ui/PackageCard.tsx`, `src/components/ui/capi/Cards.tsx`, `src/components/home/PackagesSection.tsx`, `app/page.tsx`
- Página do roteiro: `app/[slug]/(public)/roteiros/[packageId]/page.tsx` (preço, `BookingBar`, contador "Datas abertas")
- Mapas (client components): `src/components/ui/map/PricePill.tsx`, `MapWidget.tsx`, `MiniPackageCard.tsx`, `MapInfoCard.tsx`, `app/explorar/components/SearchMap.tsx`
- Listas: `app/explorar/components/PackageListPanel.tsx`, `app/[slug]/(public)/roteiros/page.tsx`, `app/destinos/[destination-slug]/page.tsx`, `app/destinos/[destination-slug]/roteiros/page.tsx`
- Guias: `app/destinos/[destination-slug]/guias/[guide-id]/page.tsx`, `app/[slug]/(public)/guias/[guideId]/page.tsx`, `app/guias/[id]/page.tsx`
- Filtro de preço mín./máx.: `app/explorar/components/FilterBar.tsx`
- API pública devolve `price`/`extraGuidePrice`: `packages/routes/public.route.ts`, `packages/routes/search.route.ts`, `destinations/routes/public.route.ts`, `GET /packages/:id/guides`.

### Idiomas

- Não existe campo de idioma no banco. `GuideProfile` (`apps/api/prisma/schema.prisma`) tem `especialidades`, `regioes`, `portfolioPhotos` e a credencial.
- Os cards já aceitam `languages?: string[]` (`Cards.tsx`, `GuideCard.tsx`), mas nada os preenche.
- O perfil do guia é editado em `app/[slug]/(painel)/painel/perfil/page.tsx` e gravado em `apps/api/src/modules/guides/guides.routes.ts`. O cadastro inicial fica em `app/cadastro/guia/page.tsx` → `guide-signup.routes.ts`.

## 4. Abordagens consideradas

- **A) Virada automática pela data — ESCOLHIDA pelo dono.** Uma variável com a data de lançamento, lida em tempo de execução pela API e pelo site. Antes da data: sem preço, sem datas, sem reservas. Depois: tudo aparece sozinho. Para adiar, basta trocar a data na Railway. Custo: o site pode levar até cerca de 5 minutos para virar, por causa do cache.
- **B) Chave manual.** Manter liga/desliga e desligar na Railway no dia 18. O código é mais simples, mas o site precisaria de um novo build (`NEXT_PUBLIC_*`) e alguém teria de lembrar. Descartada: contraria o anti-objetivo "depender de alguém lembrar".

**Esconder o preço:** na **API e na tela** (decisão do dono). Esconder só na tela deixaria o preço visível no JSON.

## 5. Desenho

### 5.1 A data de lançamento

- **Uma variável de ambiente só**, `LANCAMENTO`, no formato ISO com fuso: `2026-12-18T00:00:00-03:00`. Ela fica definida **na API** e **no site** (sem `NEXT_PUBLIC_`, lida em runtime pelo servidor do Next).
- API: um helper `isPreLancamento(now = new Date())` em `shared/utils/` (no lugar de `em-breve.ts`) devolve `true` enquanto `now < LANCAMENTO`.
- Site: um helper equivalente, usado **só no servidor** (server components e route handlers). Client components (mapa, filtro, `/explorar`) recebem a informação por props, vinda da página servidora, ou dependem de o preço vir ausente da API (ver 5.3).
- **Variável ausente = já lançado** (sem restrição). _Decisão do agente:_ assim os ambientes local e de teste ficam como sempre foram. O risco (fazer deploy em produção sem a variável e expor preço) é coberto por um item obrigatório no checklist de deploy (seção 7).
- Data inválida: tratar como ausente e registrar um aviso no log. _Decisão do agente._
- `EM_BREVE` / `NEXT_PUBLIC_EM_BREVE` são **removidas**, assim como o `ARG` do Dockerfile. Tudo o que elas faziam passa a ser feito por `isPreLancamento()` ou deixa de existir (cadastro de parceiros).

### 5.2 Cadastro de parceiros abre agora

- Remover o bloqueio de `POST /auth/register-guide` e `POST /tenants/signup`.
- Remover o `<EmBreveAviso />` de `/cadastro/guia` e `/onboarding`.
- O painel do guia e da operadora continua igual: eles veem e editam preço, horários e disponibilidade normalmente, inclusive antes do lançamento.

### 5.3 Pré-lançamento (antes da data)

**API**

- As rotas **públicas** (sem autenticação de dono/guia) **omitem** `price`, `extraGuidePrice` e qualquer campo derivado de preço (ex.: menor preço do guia, faixas do filtro), e **não devolvem slots/datas disponíveis** nem contagem de datas. Os campos saem do JSON; não vão como `0`.
- A busca do `/explorar` ignora os filtros de preço mín./máx. e a ordenação por preço enquanto for pré-lançamento.
- As rotas autenticadas do painel continuam devolvendo tudo.
- `POST` de reserva e de repagamento respondem **503** com `{ message: "Reservas em breve" }` (mantém o comportamento atual, só troca a chave).
- Cada rota pública afetada recebe um teste "antes da data: sem preço e sem datas" e "depois da data: com preço e datas".

**Site**

- No lugar do preço: **"Valores a partir de 18/12"**, e no lugar do seletor de datas/reserva: **"Datas e reservas a partir de 18/12"**. _Texto proposto pelo agente, a confirmar pelo dono._ A data no texto sai da variável `LANCAMENTO` (formato `dd/MM`), para que adiar o lançamento não exija mudar código.
- Esconder: pílulas de preço do mapa, filtro de preço do `/explorar`, contador "Datas abertas", `BookingBar` e o botão de reservar.
- Manter o formulário de interesse (Lead) e o `SejaOPrimeiro` onde já existem.
- Componentes que mostram preço tratam o preço ausente sem quebrar a tela (sem "R$ NaN" nem "R$ 0").
- Mobile-first: o texto substituto cabe nos cards em telas de 360px.

**Exceção: guia logado vê o preço do roteiro (decisão do dono)**

O guia precisa saber quanto vale um roteiro de operadora antes de pedir para participar. Para isso **não** se mexe no cache das páginas públicas (elas continuam iguais para todos e sem preço). O preço chega por fora, no navegador do guia:

- API: nova rota autenticada, só para `CONDUTOR` **aprovado**, que devolve `{ packageId, price, extraGuidePrice }` dos roteiros ativos (ex.: `GET /guides/me/package-prices`). Recusa turista, anônimo e guia ainda não aprovado. _A exigência de "aprovado" é decisão do agente:_ é o mesmo critério para pedir participação, e impede que alguém crie uma conta de guia só para ver preços.
- Site: o `PackageJoinButton` (`src/components/membership/PackageJoinButton.tsx`, já client, já restrito a guia logado, já com uma chamada única por página via cache de módulo) passa a carregar também essa lista e mostra "Valor: R$ X" junto do botão. O mesmo vale para a versão completa na página do roteiro.
- Só o preço. Datas disponíveis continuam escondidas para o guia nas páginas públicas (ele vê a própria agenda no painel).
- Depois do lançamento a rota pode continuar existindo; o preço já aparece para todos.

### 5.4 Depois da data

O comportamento volta a ser exatamente o de hoje com `EM_BREVE` desligado: preço, datas e reservas visíveis. Não há outra mudança.

### 5.5 Idiomas do guia

**Banco** — novo modelo:

```
GuideLanguage
  id        String  @id @default(cuid())
  guideId   -> GuideProfile (onDelete: Cascade)
  idioma    String          // "Português", "Inglês", "Espanhol" ou texto livre
  nivel     NivelIdioma     // BASICO | INTERMEDIARIO | FLUENTE
  @@unique([guideId, idioma])
```

`String[]` não serve porque não guarda o nível. **Sem `tenantId`**: o `GuideProfile` é global (liga-se às operadoras por `GuideAffiliation`), então a tabela segue o padrão de `GuideDestination`, só com `guideId`. _Decisão do agente._

**API**

- Zod no `register-guide` e na rota de perfil do guia: lista de `{ idioma, nivel }`, idioma com 2–40 caracteres (trim), sem repetição (comparação sem diferenciar maiúsculas e minúsculas), no máximo 10 idiomas. _Limites definidos pelo agente._
- Salvar substitui a lista inteira (apaga e recria dentro de `prisma.$transaction`).
- Idiomas **opcionais** no cadastro. _Decisão do agente:_ para não travar o cadastro de quem já está entrando; o guia completa depois no painel.
- As rotas públicas de guia devolvem `languages: { idioma, nivel }[]`.

**Site**

- Em `/cadastro/guia` e `painel/perfil`: uma linha por idioma, com o campo de idioma (sugestões Português, Inglês, Espanhol, e aceita texto livre) e o seletor de nível. Um botão "Adicionar idioma" e um botão para remover a linha.
- Um ⓘ ao lado de "Nível", que abre ao toque no celular e ao passar o mouse no computador, com o texto abaixo. _Texto proposto pelo agente, a confirmar pelo dono:_
  - **Básico:** entende e se comunica com frases simples; consegue passar as informações essenciais do passeio.
  - **Intermediário:** conversa com tranquilidade sobre o roteiro e responde às perguntas dos turistas, com algumas limitações.
  - **Fluente:** conduz o passeio inteiro no idioma, com explicações detalhadas e naturais.
- Os cards de guia e o perfil público mostram os idiomas com o nível (ex.: "Inglês · Intermediário"). O formato `string[]` atual dos cards vira `{ idioma, nivel }[]`, ou é montado como string. A escolha fica para o plano.

## 6. Ordem sugerida (grupos pequenos, o dono testa e commita entre eles)

1. **Abrir o cadastro de parceiros** (5.2).
2. **`LANCAMENTO` na API:** o helper, o bloqueio de reserva, a remoção de preço e datas das rotas públicas e a rota de preços para guia aprovado, com testes.
3. **`LANCAMENTO` no site:** os textos substitutos, esconder mapa/filtro/contador, o preço no `PackageJoinButton` e remover `EM_BREVE`.
4. **Idiomas:** banco, API e telas.

**Push só depois do grupo 3 (decisão do dono).** Hoje a `EM_BREVE` não esconde preço, e a Railway faz deploy a cada push em `main`. Se o grupo 1 subir sozinho, os preços cadastrados pelos guias novos ficam públicos. Por isso os grupos 1 a 3 são testados e commitados localmente, um de cada vez, e vão juntos num único push. O grupo 4 pode subir depois, separado.

## 7. Checklist de deploy (obrigatório)

- Definir `LANCAMENTO=2026-12-18T00:00:00-03:00` **na API e no site** na Railway **antes** do deploy do grupo 2/3.
- Depois do deploy, conferir no navegador e no JSON de `/packages/search` que não aparece nenhum `price`.
- Em 18/12, depois das 00:05, conferir que os preços e as datas aparecem e que uma reserva de teste pode ser criada.

## 8. Pontos em aberto para o dono

1. Os textos "Valores a partir de 18/12" e "Datas e reservas a partir de 18/12".
2. Os textos do ⓘ dos níveis de idioma.
