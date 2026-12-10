# E-mails com a marca CAPI: desenho

Data: 2026-12-09 · Status: aguardando aprovação do dono

## Intenção

Hoje quase todos os e-mails do CAPI saem em texto puro, sem identidade. O dono quer que quem recebe (turista, guia, agência) sinta três coisas ao abrir qualquer e-mail:

- **oficialidade**: parece vir de uma empresa séria, não de um sistema genérico
- **modernidade**: visual limpo e atual
- **identidade**: reconhece o CAPI à primeira vista

A informação continua fácil de achar. O e-mail também é um ponto de fortalecimento da marca.

## Objetivos

- Todos os e-mails enviados pela API usam a mesma moldura visual CAPI (direção **B**, escolhida na prévia).
- Cada e-mail tem um bloco de contato, seguindo o padrão de mercado.
- Os e-mails funcionam bem no celular, no Gmail (web e app), no Outlook e no Apple Mail.

## Fora do escopo

- Mudar o conteúdo ou as regras de **quando** cada e-mail é enviado. Só muda a apresentação. O texto pode ser reescrito apenas para caber na estrutura (título, frase de abertura, detalhes).
- Templates no painel do Brevo.
- Subdomínio de marca para links e rastreamento de abertura e clique.
- Modo escuro dedicado. Basta não quebrar: cores sólidas e logo sobre fundo branco.
- E-mails de marketing ou newsletter.

## O que seria fracasso

- E-mail cair no spam ou ficar ilegível no Gmail ou Outlook.
- Perder dados que o e-mail em texto mostrava hoje (código da reserva, data, ponto de encontro, código de confirmação etc.).
- Vazar no HTML dados digitados pelo usuário sem escapar (nome, mensagem do lead), abrindo brecha para injeção de HTML.
- Visual "genérico de template" que não lembra o CAPI.

## Restrições

- **Fontes:** Gmail e Outlook ignoram web fonts. Títulos usam `Georgia, 'Times New Roman', serif` (substituto da Playfair Display) e o texto usa `Arial, Helvetica, sans-serif` (substituto da Plus Jakarta Sans). Pode-se declarar Playfair/Jakarta primeiro na pilha para o Apple Mail, mas sem depender delas.
- **HTML de e-mail:** layout em `<table>`, estilos inline, sem CSS externo nem JS. Um `<style>` no `<head>` é permitido apenas para a media query de mobile.
- **Imagens:** só o logo, por URL absoluta pública. O `logo.png` atual tem 1830×1652 e 866 KB, pesado demais. É preciso gerar uma versão para e-mail (~240px de largura, menos de 30 KB) em `apps/web/public/images/email/logo-email.png`. A URL é montada com `webUrl()` (`${webUrl()}/images/email/logo-email.png`), igual aos demais links dos e-mails. Em produção, isso resolve para `https://capiturismo.com.br/...`. Fora de produção a imagem pode não carregar, e o `alt="CAPI"`, com texto estilizado, segura o visual. **Ordem de deploy:** o web, que contém o logo, sobe antes ou junto da API.
- **Brevo:** a documentação da API v3 diz que **só um corpo por envio** é aceito (`htmlContent` **ou** `textContent`). O cliente atual em `apps/api/src/shared/email.ts` já faz isso certo: envia o HTML quando ele existe. Isso fica como está. A versão em texto continua sendo gerada e enviada, e é usada pelo Resend (que aceita os dois) e pelos testes.
- **Mobile-first** (regra do projeto): largura máxima de 600px, coluna cheia no celular, botão com altura de 44px ou mais e texto do corpo com 15px ou mais.
- O texto continua em PT-BR. O contato é `suportecapitur@gmail.com`: é o e-mail oficial por enquanto, por decisão do dono.

## Caminhos considerados

| Caminho                                      | Prós                                                                                                 | Contras                                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| **A. Moldura própria em código** (escolhido) | Segue o padrão atual (funções que devolvem texto), sem dependência nova, funciona com Brevo e Resend | HTML de e-mail exige cuidado manual                                                 |
| B. React Email                               | Componentes JSX e pré-visualização                                                                   | Coloca React e uma dependência nova na API só para isso                             |
| C. Templates no painel do Brevo              | Editável sem deploy                                                                                  | Prende ao Brevo, quebra o fallback do Resend, divide a lógica entre código e painel |

O dono escolheu **A**.

## Desenho visual (direção B, aprovada)

Tokens tirados de `apps/web/app/globals.css`:

| Uso                        | Cor                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| Fundo externo              | areia `#f7f5f2`                                                                                        |
| Cartão                     | branco `#ffffff`, borda `#e3ddd5`, raio 12px                                                           |
| Texto principal            | `#1c1916`                                                                                              |
| Texto secundário / rótulos | `#5f574e` / `#7d7469`                                                                                  |
| Linhas da tabela           | `#efebe6`                                                                                              |
| Etiqueta e botão           | ocre `#9a621c` (texto do botão branco)                                                                 |
| Links no corpo             | `#82511a`                                                                                              |
| Rodapé                     | terra `#3d2415`, texto `#f7f5f2`, secundário `#cdc5bb`, filete `#5c3d2a`, e-mail em destaque `#e0ae63` |

Estrutura, de cima para baixo, num único bloco de 600px centralizado:

```
┌──────────────── fundo areia ────────────────┐
│ ┌─────────── topo branco ──────────────┐    │
│ │              [logo CAPI]              │    │
│ ├───────────── corpo branco ────────────┤    │
│ │          ETIQUETA (ocre, caps)        │    │
│ │       Título em serifa (22–24px)      │    │
│ │     Frase de abertura (cinza, 15px)   │    │
│ │  ┌ Detalhes ───────────────────────┐  │    │
│ │  │ Código             A1B2C3       │  │    │
│ │  │ Passeio            Pedra Furada │  │    │
│ │  └─────────────────────────────────┘  │    │
│ │  (parágrafos / aviso opcional)        │    │
│ │          [ Botão ocre de ação ]       │    │
│ ├──────────── rodapé terra ─────────────┤    │
│ │            Fale com o CAPI            │    │
│ │ suportecapitur@gmail.com · ou responda│    │
│ │ ───────────────────────────────────── │    │
│ │ caminho entre quem explora e quem     │    │
│ │ opera · capiturismo.com.br            │    │
│ │ Você recebeu este e-mail porque …     │    │
│ │ (resumo: Gerenciar notificações)      │    │
│ └───────────────────────────────────────┘    │
└──────────────────────────────────────────────┘
```

Peças obrigatórias e opcionais por e-mail:

- **Etiqueta** (obrigatória): RESERVA, CONTA, CADASTRO, AGÊNCIA, NOVIDADES ou LEAD.
- **Título** e **abertura** (obrigatórios).
- **Detalhes** (opcional): lista de pares rótulo/valor. Pares sem valor (por exemplo, ponto de encontro nulo) são omitidos.
- **Destaque de código** (opcional): para o código de confirmação de troca de e-mail, um bloco grande e espaçado.
- **Aviso** (opcional): caixa ocre-clara `#fbf6ec`, borda `#edd09f`, para avisos como "o código vale 15 minutos" ou "ignore se não foi você".
- **Botão** (opcional): um único botão de ação.
- **Motivo do envio** (obrigatório, no rodapé): uma frase por e-mail.
- **Pré-cabeçalho** (preheader) oculto: a frase que aparece ao lado do assunto na caixa de entrada.

### Contato (padrão de mercado)

Fica no rodapé terra, em todos os e-mails voltados a turista, guia e agência: "**Fale com o CAPI**", o endereço `suportecapitur@gmail.com` como link `mailto:` e "ou responda este e-mail".

Para "responda este e-mail" ser sempre verdade, independente do `EMAIL_FROM` de cada ambiente, todo envio leva **Reply-To: `suportecapitur@gmail.com`**. Isso exige adicionar `replyTo?: string` em `EmailMessage`, mapeando para `replyTo: { email }` no Brevo e para `reply_to` no Resend. Em produção, o `EMAIL_FROM` será `CAPI <reservas@capiturismo.com.br>`, conforme o checklist de domínio de 09/12.

Descadastro **não** é obrigatório em e-mails transacionais (reserva, conta, cadastro). O **resumo de novidades** traz no rodapé um link "Ver minhas notificações", que aponta para a mesma página que o digest já abre hoje (`/pendencias` para a equipe, `/` para os demais). Não existe preferência de opt-out no sistema. Criar uma está **fora do escopo** (exigiria migração, endpoint e página) e fica como ideia futura.

**E-mail interno (Novo lead, #17):** vai só para `LEAD_NOTIFY_EMAIL`, da equipe. Usa a mesma moldura, mas o rodapé **não tem** o bloco "Fale com o CAPI" nem Reply-To de suporte. Fica só a tagline e "Aviso interno do CAPI".

## Arquitetura

- Novo módulo `apps/api/src/shared/email-layout.ts`:
  - `renderEmail({ tag, title, intro, details?, code?, notice?, paragraphs?, button?, reason, preheader, footerExtra? })` devolve `{ html, text }`.
  - Gera o HTML da moldura **e** a versão em texto a partir dos mesmos dados, para as duas nunca divergirem.
  - Todo valor dinâmico passa por `escapeHtml()` antes de entrar no HTML.
  - Constantes de cor e o e-mail de suporte ficam num único lugar desse módulo.
- Cada arquivo em `modules/*/emails/` passa a montar seus dados e chamar `renderEmail`. Os e-mails hoje escritos dentro das rotas (troca de e-mail, redefinição de senha, cancelamentos, lead) ganham um arquivo próprio em `emails/` do módulo, seguindo o padrão dos que já existem. Templates que já têm arquivo **ficam onde estão** (ex.: aprovação e recusa de guia continuam em `bookings/emails/`). Não há mudança de pastas.
- As rotas passam a enviar `{ subject, html, text }`. Os assuntos atuais se mantêm.
- `shared/email.ts`: `EmailMessage` ganha `replyTo?: string`. O Brevo mapeia para `replyTo: { email }`. O SDK do Resend (v6) já aceita `replyTo` com o mesmo nome. O corpo do Brevo continua sendo um só (HTML quando houver).

## Inventário (17 envios)

| #   | E-mail                                 | Onde é enviado hoje                      | Para                         | Etiqueta  |
| --- | -------------------------------------- | ---------------------------------------- | ---------------------------- | --------- |
| 1   | Reserva recebida                       | `bookings/routes/create.route.ts`        | turista                      | RESERVA   |
| 2   | Nova reserva recebida (guia)           | `bookings/routes/create.route.ts`        | guia                         | RESERVA   |
| 3   | Reserva confirmada (pagamento)         | `webhooks/webhooks.routes.ts`            | turista                      | RESERVA   |
| 4   | Reserva confirmada (manual)            | `bookings/routes/admin.route.ts`         | turista                      | RESERVA   |
| 5   | Reserva cancelada (pela agência)       | `bookings/routes/admin.route.ts`         | turista                      | RESERVA   |
| 6   | Cancelamento confirmado (pelo turista) | `bookings/routes/cancel.route.ts`        | turista                      | RESERVA   |
| 7   | Reserva cancelada (horários futuros)   | `bookings/cancel-future-slots.ts`        | turista                      | RESERVA   |
| 8   | Reserva expirou                        | `bookings/expiry.job.ts`                 | turista                      | RESERVA   |
| 9   | Conta de guia aprovada                 | `guide-signup/platform-guides.routes.ts` | guia                         | CADASTRO  |
| 10  | Cadastro de guia precisa de ajustes    | `guide-signup/platform-guides.routes.ts` | guia                         | CADASTRO  |
| 11  | Agência aprovada                       | `tenants/tenants.routes.ts`              | agência                      | AGÊNCIA   |
| 12  | Atualização do cadastro da agência     | `tenants/tenants.routes.ts`              | agência                      | AGÊNCIA   |
| 13  | Redefinição de senha                   | `auth/routes/request-password-reset.ts`  | usuário                      | CONTA     |
| 14  | Código de confirmação de e-mail        | `account/account.routes.ts`              | novo e-mail                  | CONTA     |
| 15  | E-mail de acesso alterado              | `account/account.routes.ts`              | e-mail antigo                | CONTA     |
| 16  | Resumo de novidades                    | `notifications/digest.job.ts`            | usuário                      | NOVIDADES |
| 17  | Novo lead (interno)                    | `leads/lead-notify.ts`                   | equipe (`LEAD_NOTIFY_EMAIL`) | LEAD      |

Os e-mails 3 e 4 compartilham o template `booking-confirmed-email.ts` (parâmetro `manual`).

## Testes

- `email-layout.test.ts`: a moldura contém o logo com `alt`, o rodapé com o e-mail de suporte e a tagline; escapa HTML em valores dinâmicos; omite detalhes vazios; a versão em texto contém os mesmos dados.
- Cada template: testes existentes adaptados para checar `html` e `text`. Os dados essenciais (código, data, ponto de encontro, link) aparecem nos dois.
- `email.test.ts`: o cliente Brevo envia `replyTo: { email }` quando informado.
- Revisão visual manual: um script ou rota de dev gera os 17 HTMLs em pasta local para abrir no navegador, e um envio real de teste ao Gmail (web e celular).

## Decidido pelo dono

- Direção visual **B** (moldura com rodapé terra).
- Caminho **A** (moldura própria em código).
- Contato: `suportecapitur@gmail.com`, no rodapé, em todos os e-mails.

## Calls do Claude (o dono pode corrigir)

- Os 17 e-mails recebem a moldura, não só alguns.
- O texto puro é mantido junto do HTML.
- O logo vai em versão leve, hospedada no site.
- O resumo de novidades tem "Ver minhas notificações", que abre a página que o digest já usa. Opt-out real fica para o futuro.
- Reply-To `suportecapitur@gmail.com` em todos os envios a turista, guia e agência.
- O lead interno usa a moldura sem o bloco de contato.
- A URL do logo vem de `webUrl()`, e o web sobe antes ou junto da API.
- Os templates existentes não mudam de pasta.
- Os assuntos atuais se mantêm.

## Deixado para quem implementa

- O texto exato do título, da abertura e do botão de cada e-mail, dentro do tom atual.
- O destino de cada botão, usando rotas existentes do web (ex.: `/minha-conta`, `/[slug]/painel/reservas`, `/[slug]/admin`, link de redefinição já gerado).
- A ordem de migração dos e-mails em grupos pequenos (regra do projeto: o dono testa e commita entre os grupos).
