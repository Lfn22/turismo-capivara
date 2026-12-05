# Roteiro de verificação com o Mercado Pago (G6-02)

**Data:** 2026-12-04
**Spec:** `docs/superpowers/specs/2026-12-01-prontidao-producao-design.md`, seção 7, Grupo 6, item G6-02
**Quem roda:** o dono. Quem executa o código acompanha e registra; não faz chamadas ao Mercado Pago.
**Código de referência:** `main` em `8f7d181`.

## 1. O que mudou em relação ao spec

O spec pede "pagar no sandbox → reserva confirma na tela". A documentação do Mercado Pago não descreve nenhuma forma de aprovar um PIX com credenciais de teste: o pagamento é criado e fica pendente. A página de teste de PIX diz que "só será possível verificar o funcionamento da sua integração por meio de uma requisição, e não simulando uma compra".

Por isso o roteiro tem duas partes:

| Parte | Credenciais | Onde roda                 | O que cobre                                                                                                                                                |
| ----- | ----------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A     | de teste    | máquina local, com túnel  | cadastro, aprovação, roteiro, horário, reserva, QR, webhook de pagamento pendente, expiração, novo pagamento, confirmação manual, cancelamento sem estorno |
| B     | de produção | site publicado no Railway | PIX real de valor mínimo, confirmação na tela, consulta, cancelamento com estorno                                                                          |

A Parte B usa dinheiro de verdade, que volta pelo estorno do último passo. Só o dono decide rodá-la.

## 2. Três fatos do código que o roteiro precisa

1. **A API não envia `notification_url` ao criar o PIX** (`apps/api/src/services/payment.service.ts:61-80`). O webhook só chega se a URL estiver cadastrada no painel do Mercado Pago, em Suas integrações → Webhooks → Configurar notificações.
2. **O endereço do webhook é `POST /webhooks/mercadopago`** na API (não no web). A assinatura é conferida com `MP_WEBHOOK_SECRET`; assinatura errada responde 500 e gera erro no Sentry.
3. **O vencimento do PIX é calculado como "agora + 30 minutos" antes da chamada.** A documentação diz que a data "deve estar entre 30 minutos até 30 dias a partir da data de emissão do pagamento". Quando o pedido chega ao Mercado Pago já passaram alguns milissegundos, então o prazo pode ficar abaixo do mínimo. É a primeira coisa a observar (passo A5).

## 3. Parte A — local, com credenciais de teste

### 3.1 Preparação

> **Banco:** o `DATABASE_URL` de `apps/api/.env` aponta hoje para o banco do Railway. Este roteiro **não pode** rodar contra ele. Troque para o banco local antes de qualquer comando e confira duas vezes.

1. Abrir o Docker Desktop e subir o Postgres local:
   ```powershell
   docker compose up -d postgres
   ```
2. Em `apps/api/.env`, guardar o valor atual de `DATABASE_URL` em um comentário e trocar por:
   ```
   DATABASE_URL=postgresql://turismo:turismo123@localhost:5432/turismo_dev
   ```
   Se existir `DIRECT_URL` no arquivo, trocar também, pelo mesmo valor: o Prisma usa as duas.
3. Conferir que o arquivo aponta para `localhost` antes de continuar:
   ```powershell
   Select-String -Path apps/api/.env -Pattern '^(DATABASE_URL|DIRECT_URL)='
   ```
   As linhas mostradas têm de conter `@localhost:5432/turismo_dev`. **O `seed` do passo seguinte apaga reservas, horários e roteiros do banco para o qual o arquivo aponta.** Se aparecer qualquer endereço do Railway, parar.
4. Aplicar as migrations e carregar os dados de exemplo no banco local:
   ```powershell
   corepack pnpm -C apps/api exec prisma migrate deploy
   corepack pnpm -C apps/api run seed
   ```
   O seed cria o administrador da plataforma `superadmin@capi.turismo` com a senha `superadmin123` (ou os valores de `SUPER_ADMIN_EMAIL` e `SUPER_ADMIN_PASSWORD`, se definidos).
5. No painel do Mercado Pago, em Suas integrações → sua aplicação → Testes → Credenciais de teste, copiar o Access Token de teste para `MP_ACCESS_TOKEN` em `apps/api/.env`.
6. Abrir um túnel público para a API (porta 3333). Qualquer um serve:
   ```powershell
   cloudflared tunnel --url http://localhost:3333
   ```
   Anotar a URL `https://...` que ele mostrar.
7. No painel do Mercado Pago, em Webhooks → Configurar notificações:
   - **URL modo teste:** `https://<url do túnel>/webhooks/mercadopago`
   - **Eventos:** Pagamentos
   - Salvar e copiar a assinatura secreta para `MP_WEBHOOK_SECRET` em `apps/api/.env`.
   - **Não mexer na URL modo produção.**
8. Subir os dois serviços em terminais separados e deixar os logs à vista:
   ```powershell
   corepack pnpm -C apps/api run dev
   corepack pnpm -C apps/web run dev
   ```
9. No painel do Mercado Pago, usar "Simular notificação" para a URL de teste e conferir no log da API que a chamada chegou. Com um id de pagamento inventado, o esperado é a API responder 503 ("Falha ao buscar pagamento no Mercado Pago") ou 200; o que importa aqui é **não** aparecer "Assinatura de webhook inválida".

### 3.2 Passos

Para cada passo, anotar na tabela da seção 5: o que aconteceu, a hora, e as linhas de log da API que tenham `webhook`, `payment-service` ou `cron`.

| #   | Ação                                                                                        | Onde                                   | O que observar                                                                                                                                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | Cadastrar um guia novo                                                                      | `http://localhost:3000/cadastro/guia`  | Cadastro conclui; o guia cai na tela de status aguardando aprovação                                                                                                                                                                                              |
| A2  | Aprovar o guia como administrador da plataforma                                             | `/super-admin/guias`                   | Guia passa a aprovado e consegue entrar no painel                                                                                                                                                                                                                |
| A3  | Como guia, criar um roteiro com o menor preço que o formulário aceitar e pedir a publicação | `/independente/painel/roteiros/novo`   | O pedido aparece para a plataforma em `/super-admin/roteiros`; depois de aprovado, o roteiro aparece na busca pública                                                                                                                                            |
| A4  | Criar um horário para daqui a 3 dias ou mais                                                | `/independente/painel/disponibilidade` | O horário aparece no dia certo no calendário e na lista                                                                                                                                                                                                          |
| A5  | Como visitante (janela anônima), reservar esse horário                                      | página pública do roteiro → reservar   | **Ponto de inferência 1.** A tela de checkout mostra o QR do PIX. No log da API **não** aparece "createPixPayment falhou". Se a criação falhar com erro do Mercado Pago citando `date_of_expiration`, parar e registrar a resposta: a correção é usar 31 minutos |
| A6  | Olhar o log da API logo depois da reserva                                                   | terminal da API                        | Chegou um `POST /webhooks/mercadopago`? Com qual `action` (`payment.created`)? Respondeu 200? A reserva continua pendente?                                                                                                                                       |
| A7  | Consultar a reserva pelo código e e-mail                                                    | `/independente/minha-reserva`          | Mostra a reserva pendente com o PIX                                                                                                                                                                                                                              |
| A8  | Como guia, confirmar essa reserva à mão                                                     | `/independente/painel/reservas`        | **Ponto de inferência 2a.** A reserva vira confirmada. No painel do Mercado Pago, o pagamento aparece cancelado. No log, chega um webhook `cancelled`? A reserva continua confirmada depois dele?                                                                |
| A9  | Como guia, cancelar a reserva confirmada à mão                                              | `/independente/painel/reservas`        | **Ponto de inferência 2b.** O cancelamento conclui sem erro e a vaga volta. Registrar se o log mostra tentativa de estorno e qual foi a resposta do Mercado Pago (a reserva não tem pagamento aprovado)                                                          |
| A10 | Fazer uma segunda reserva e deixar vencer                                                   | checkout                               | Depois de 30 minutos o contador zera; entre 5 e 10 minutos depois a reserva vira expirada (log `[cron:expiry] Expired booking`) e o horário volta a ficar disponível                                                                                             |
| A11 | Gerar novo pagamento para a reserva expirada                                                | `/independente/minha-reserva`          | Aparece um QR novo; a reserva volta a pendente; o log mostra a criação de um novo pagamento                                                                                                                                                                      |
| A12 | Confirmar à mão uma reserva cujo PIX já foi cancelado ou venceu no Mercado Pago             | `/independente/painel/reservas`        | Pendência do grupo 2: hoje a rota responde 502. Registrar a resposta exata do Mercado Pago que aparece no log                                                                                                                                                    |

Para não esperar os 35 minutos do passo A10, dá para vencer a reserva no **banco local**:

```powershell
docker exec turismo_postgres psql -U turismo -d turismo_dev -c "UPDATE \"Booking\" SET \"expiresAt\" = now() - interval '10 minutes' WHERE id = '<id da reserva>';"
```

O job roda a cada 5 minutos. Esse atalho não testa o vencimento do lado do Mercado Pago; se houver tempo, rodar uma vez esperando o prazo real.

### 3.3 Depois da Parte A

1. Parar os dois serviços e o túnel.
2. No painel do Mercado Pago, apagar a URL modo teste (o túnel deixa de existir).
3. **Voltar `DATABASE_URL` de `apps/api/.env` ao valor anterior** só se for mesmo necessário para o trabalho seguinte; o mais seguro é deixá-lo apontando para o banco local.

## 4. Parte B — PIX real, no site publicado

Só rodar depois da Parte A sem pendências e com o grupo 4 (deploy) resolvido.

### 4.1 Pré-requisitos

- Conta do Mercado Pago com chave PIX cadastrada.
- No Railway, serviço da API: `MP_ACCESS_TOKEN` de produção e `MP_WEBHOOK_SECRET` igual à assinatura secreta do painel.
- No painel do Mercado Pago: **URL modo produção** = `https://<domínio da API>/webhooks/mercadopago`, evento Pagamentos.
- Um roteiro publicado com o menor preço possível e um horário futuro.
- Sentry aberto no projeto `capi-api`.

### 4.2 Passos

| #   | Ação                                       | O que observar                                                                                                                                              |
| --- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Reservar o roteiro pelo celular, em 360 px | O QR aparece; o contador marca cerca de 30 minutos                                                                                                          |
| B2  | Pagar o PIX pelo aplicativo do banco       | A tela de checkout muda sozinha para confirmada em poucos segundos, sem recarregar                                                                          |
| B3  | Olhar o log da API no Railway              | Sequência real de webhooks: quais `action` chegaram, em que ordem, com que intervalo, e o status de cada resposta. Registrar tudo; é o dado que o spec pede |
| B4  | Conferir o e-mail de confirmação           | Chegou, com o código da reserva e o link de cancelamento                                                                                                    |
| B5  | Consultar a reserva pelo código e e-mail   | Mostra confirmada                                                                                                                                           |
| B6  | Cancelar pela página de cancelamento       | A reserva vira cancelada; o log mostra o estorno; o dinheiro volta à conta (anotar em quanto tempo)                                                         |
| B7  | Olhar o log depois do estorno              | Chega webhook `refunded`? A reserva continua cancelada e a vaga, livre?                                                                                     |
| B8  | Conferir o Sentry                          | Nenhum problema novo no `capi-api` durante o roteiro                                                                                                        |

Se sobrar tempo, repetir B1 e B2 deixando a aba do checkout fechada durante o pagamento e reabrindo depois: a tela tem de mostrar a reserva confirmada.

## 5. Registro

Preencher durante a execução.

| Passo | Data e hora | Resultado (ok / falhou) | O que apareceu | Linhas de log relevantes |
| ----- | ----------- | ----------------------- | -------------- | ------------------------ |
| A1    |             |                         |                |                          |
| A2    |             |                         |                |                          |
| A3    |             |                         |                |                          |
| A4    |             |                         |                |                          |
| A5    |             |                         |                |                          |
| A6    |             |                         |                |                          |
| A7    |             |                         |                |                          |
| A8    |             |                         |                |                          |
| A9    |             |                         |                |                          |
| A10   |             |                         |                |                          |
| A11   |             |                         |                |                          |
| A12   |             |                         |                |                          |
| B1    |             |                         |                |                          |
| B2    |             |                         |                |                          |
| B3    |             |                         |                |                          |
| B4    |             |                         |                |                          |
| B5    |             |                         |                |                          |
| B6    |             |                         |                |                          |
| B7    |             |                         |                |                          |
| B8    |             |                         |                |                          |

**Sequência de webhooks observada** (um por linha: hora, `action`, id do pagamento, status no Mercado Pago, resposta da API):

```

```

## 6. O que cada resultado decide

| Observação                                                      | Consequência                                                                            |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| A5: o Mercado Pago recusa o PIX por `date_of_expiration`        | Task nova neste grupo: prazo de 31 minutos, com teste                                   |
| A8 ou A12: cancelar um PIX já cancelado ou vencido devolve erro | Decidir se a confirmação manual trata `cancelled` como sucesso (pendência 2 do grupo 2) |
| A9: o Mercado Pago recusa estorno de pagamento não aprovado     | Confirma a inferência do G2-01; nada a mudar                                            |
| A9: o Mercado Pago aceita o estorno ou devolve outra coisa      | Rever o G2-01 com a resposta real em mãos                                               |
| B3: chega `approved` antes de `pending`, ou em duplicata        | Conferir que a deduplicação por pagamento e status cobre o caso observado               |
| B7: o webhook `refunded` altera a reserva                       | Task nova, com teste que reproduza a sequência                                          |

## 7. Fontes

- Teste de PIX: https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/integration-test/pix
- PIX no Checkout Transparente (prazo de 30 minutos a 30 dias): https://www.mercadopago.com.br/developers/pt/docs/checkout-api-payments/integration-configuration/integrate-pix
- Webhooks (URLs de teste e produção, assinatura, 22 segundos de espera, reenvio a cada 15 minutos): https://www.mercadopago.com.br/developers/pt/docs/your-integrations/notifications/webhooks
