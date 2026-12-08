# Lançamento de 18/12 e idiomas do guia — desenho (rascunho)

**Data:** 2026-12-08
**Estado:** brainstorming em andamento. **Desenho não aprovado. Nenhum código de produto foi alterado.**
**Para retomar:** dê `git pull`, abra este arquivo em uma nova sessão e diga "continuar a partir do desenho de 2026-12-08". Comece pela seção 6 (pergunta em aberto).
**Origem:** anotações do dono de 07/12/2026 (PDF `Notes_261208_095541.pdf`, transcrito na seção 1).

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

## 2. O que o dono quer (decidido em 08/12)

1. **Até 18/12/2026:** o site continua divulgando os roteiros, mas **sem valores, sem datas disponíveis e sem reservas**.
2. **Agora (antes de 18/12):** abrir o cadastro de **guias e de operadoras/agências** (os dois), com acesso ao painel completo. Eles cadastram preço e horários no painel antes do lançamento.
3. **A partir de 18/12:** valores e datas aparecem e as reservas abrem. "18/12 é a data para liberarmos as datas e o tempo para início das reservas."
4. **Idiomas no cadastro do guia:** português, inglês e espanhol prontos para escolher, **e o guia pode digitar outros**. Cada idioma com nível básico, intermediário ou fluente, e um ⓘ que explica cada nível.

**Por quê:** abrir a plataforma para os guias se cadastrarem e montarem roteiros e agenda antes do lançamento, sem expor preço nem receber dinheiro enquanto a estrutura fiscal e jurídica não fecha (ver `docs/superpowers/2026-12-05-alinhamento-estrutura-juridica.md`).

### Fora do escopo (sem código)

- Roteiros do Dirceu Filho: coleta de dados. Quando chegarem, usar o script de importação do catálogo (commit `3d451cb`) ou o painel.
- Simulação do cadastro: mostrar com o site rodando localmente ou prints.
- Campanha e itens de contabilidade.
- **Taxa ao turista:** o modelo já está decidido em R6 do alinhamento jurídico (turista paga x + 5% ou 7%), mas só se implementa depois que a contabilidade fechar percentual e tributação. Hoje não há taxa em lugar nenhum (`Booking.amount` é o preço do guia).

## 3. Como o código está hoje (conferido em `634c567`, 08/12)

### Modo "em breve" (commit `14fb4ec`, plano `docs/superpowers/plans/2026-12-05-grupo-6c-modo-em-breve.md`)

Uma única chave controla duas coisas: bloqueia reservas **e** bloqueia cadastro de parceiros.

- API: `EM_BREVE=true` → `apps/api/src/shared/utils/em-breve.ts` (`isEmBreve()`, preHandler `emBreve(message)` que responde 503).
  - Reservas: `bookings/routes/create.route.ts:85`, `bookings/routes/repay.route.ts:22`
  - Cadastro de parceiros: `guide-signup/guide-signup.routes.ts:109` (`POST /auth/register-guide`), `tenants/tenants.routes.ts:158` (`POST /tenants/signup`)
- Site: `NEXT_PUBLIC_EM_BREVE=true` → `apps/web/src/lib/em-breve.ts` (`EM_BREVE`). **`NEXT_PUBLIC_*` é fixada no build** (build arg no `apps/web/Dockerfile`): mudar exige novo deploy.
  - Cadastro de parceiros: `app/cadastro/guia/page.tsx:541`, `app/onboarding/page.tsx:398` (`<EmBreveAviso />`)
  - Datas/reserva: `app/[slug]/(public)/roteiros/[packageId]/page.tsx:180,368`, `app/[slug]/(public)/guias/[guideId]/page.tsx:215`, `app/destinos/[destination-slug]/page.tsx:455,465`, `app/destinos/[destination-slug]/guias/[guide-id]/page.tsx:285`

### O modo em breve atual NÃO esconde preço

Preço aparece nas telas públicas (lista a revalidar na implementação):

- Cards: `src/components/ui/PackageCard.tsx`, `src/components/ui/capi/Cards.tsx`, `src/components/home/PackagesSection.tsx`, `app/page.tsx`
- Página do roteiro: `app/[slug]/(public)/roteiros/[packageId]/page.tsx:256, 354` e `BookingBar` (`:409`)
- Mapas: `src/components/ui/map/PricePill.tsx`, `src/components/ui/map/MapWidget.tsx`, `app/explorar/components/SearchMap.tsx`
- Listas: `app/explorar/components/PackageListPanel.tsx`, `app/[slug]/(public)/roteiros/page.tsx`, `app/destinos/[destination-slug]/page.tsx`, `app/destinos/[destination-slug]/roteiros/page.tsx`
- Guias: `app/destinos/[destination-slug]/guias/[guide-id]/page.tsx:281`, `app/[slug]/(public)/guias/[guideId]/page.tsx`, `app/guias/[id]/page.tsx`
- Filtro min/max de preço: `app/explorar/components/FilterBar.tsx`
- Datas: o seletor some com `EM_BREVE`, mas o contador **"Datas abertas"** continua (`roteiros/[packageId]/page.tsx:365`).
- A API pública devolve `price`/`extraGuidePrice` no JSON (`packages/routes/public.route.ts`, `destinations/routes/public.route.ts`, busca do `/explorar`).

### Idiomas

- **Não existe campo de idioma no banco.** `GuideProfile` (`apps/api/prisma/schema.prisma:156`) tem `especialidades`, `regioes`, `portfolioPhotos`, credencial.
- Os cards já aceitam `languages?: string[]` (`Cards.tsx:198,214`, `GuideCard.tsx:14,36`), mas ninguém preenche.
- Perfil do guia é editado em `app/[slug]/(painel)/painel/perfil/page.tsx` e gravado em `apps/api/src/modules/guides/guides.routes.ts`. Cadastro inicial em `app/cadastro/guia/page.tsx` → `guide-signup.routes.ts`.

## 4. Abordagens para a virada de 18/12

- **A) Automático pela data (recomendada).** Uma variável com a data de lançamento (ex.: `LANCAMENTO=2026-12-18`, 00:00 de São Paulo) lida pela API e pelo site em tempo de execução. Antes da data: sem preço, sem datas, sem reservas. Depois: tudo aparece sozinho. Adiar = trocar a data. Custo: páginas em cache do Next podem levar alguns minutos para virar; o site precisa ler a data em runtime (não `NEXT_PUBLIC_*`, ou a virada exigiria rebuild).
- **B) Manual.** Manter uma chave liga/desliga e desligar na Railway no dia 18. Código mais simples, mas o site precisa de redeploy (`NEXT_PUBLIC_*` no build) e alguém tem de lembrar.

Em ambas: separar o bloqueio de cadastro de parceiros (abre agora) do bloqueio de reservas/preço/datas (abre em 18/12).

## 5. Rascunho do desenho (assumindo A — confirmar)

1. **Cadastro de parceiros abre:** remover o `emBreve` de `register-guide` e `tenants/signup` e o `EmBreveAviso` de `/cadastro/guia` e `/onboarding`. O painel do guia/operadora já permite cadastrar preço e horários.
2. **Pré-lançamento (antes da data):**
   - API: rotas públicas **omitem** `price`/`extraGuidePrice` e as datas disponíveis; criar reserva e repagar continuam recusando (503 `Reservas em breve`). Painéis autenticados continuam vendo preço.
   - Site: no lugar do preço, "Valores e datas a partir de 18/12" (texto a confirmar); esconder pílulas de preço do mapa, filtro de preço e o contador "Datas abertas"; manter o formulário de interesse (Lead).
3. **Idiomas:**
   - Banco: modelo `GuideLanguage` (guia, idioma `String`, nível enum `BASICO | INTERMEDIARIO | FLUENTE`, único por guia+idioma). `String[]` não guarda nível.
   - API: Zod no `register-guide` e na rota de perfil; rotas públicas devolvem os idiomas.
   - Site: campo idioma (sugestões português/inglês/espanhol + texto livre) + nível, com ⓘ explicando cada nível, em `/cadastro/guia` e `painel/perfil`; cards e perfil público mostram idioma e nível.

## 6. Pergunta em aberto — começar por aqui

1. **A ou B** para a virada de 18/12? (Recomendação: A.)
2. Confirmar: esconder o preço também na API (recomendado, para não vazar pelo navegador) ou só na tela?
3. Texto exato no lugar do preço e das datas.
4. Texto do ⓘ de cada nível de idioma.

Depois das respostas: escrever a versão final deste desenho, aprovação do dono, plano (`superpowers:writing-plans`), implementação. **Sem commits pelo agente: o dono commita.**
