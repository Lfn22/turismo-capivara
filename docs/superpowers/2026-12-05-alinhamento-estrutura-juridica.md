# Alinhamento da plataforma com a "Estrutura do CAPI — Jurídica, Financeira e Operacional"

**Data:** 2026-12-05
**Documento de origem:** `Estrutura do CAPI - Juridica Financeira e Operacional.docx` (documento de trabalho de dezembro de 2026, base para a reunião com a assessoria jurídica).
**Código de referência:** `main` em `8f7d181`.
**Como ler:** para cada seção do documento, o que ele diz, o que a plataforma faz hoje, e a distância entre os dois. No fim, o que já foi corrigido, o que depende de decisão e a ordem sugerida de trabalho.

Este arquivo descreve o estado do código. Não é parecer jurídico.

## 1. Resumo

A plataforma **não está alinhada** ao documento na maior parte dos pontos. O documento descreve um marketplace com split de pagamento, repasse depois do passeio, política única de cancelamento, contrato com o guia e termos aceitos. O código hoje é um sistema de reserva em que todo o dinheiro entra em uma única conta do Mercado Pago, não há taxa, não há repasse, não há registro de que o passeio aconteceu e ninguém aceita termo nenhum.

| Seção do documento             | Situação     | Distância                                                                               |
| ------------------------------ | ------------ | --------------------------------------------------------------------------------------- |
| 1. Recebimento (split)         | Não alinhado | Grande: não existe split nem conta do guia                                              |
| 2. Retenção e repasse          | Não alinhado | Grande: não existe repasse nem evento de conclusão                                      |
| 3. Cancelamento e reembolso    | Parcial      | Média: o código tem uma regra, os termos prometem outra                                 |
| 4. Tributos e notas            | Não alinhado | Fora do código hoje; depende do split                                                   |
| 5. Contrato com os guias       | Não alinhado | Não existe contrato nem aceite                                                          |
| 6.1 Cadastur                   | Parcial      | Há comprovante e aprovação manual; falta validade e revalidação                         |
| 6.2 MEI/CNPJ do guia           | Não alinhado | Guia só informa CPF                                                                     |
| 6.3 Responsabilidade solidária | Parcial      | Há avaliações; falta suspensão, denúncia e penalidade                                   |
| 6.4 Termos do turista          | Não alinhado | Um termo curto para todos, sem aceite                                                   |
| 6.5 Chargeback                 | Não alinhado | Nenhum tratamento                                                                       |
| 6.6 LGPD                       | Parcial      | Há hash de CPF e rotas de exportar e excluir; faltam tela, retenção e itens na política |

## 2. Seção por seção

### 2.1 Recebimento dos pagamentos

**Documento:** split de pagamento como modelo; conta do guia no Mercado Pago como condição de cadastro; repasse manual só como exceção, com instrumento próprio.

**Plataforma hoje:**

- Todo pagamento usa um único `MP_ACCESS_TOKEN`, o da plataforma (`apps/api/src/services/payment.service.ts:43,60`). O valor integral do turista entra na conta do CAPI.
- O corpo enviado ao Mercado Pago não tem `application_fee`, `marketplace_fee` nem `collector_id` (`payment.service.ts:61-80`).
- Não há OAuth com a conta do guia nem campo para guardar credencial ou identificador do Mercado Pago em `GuideProfile` ou `Tenant`.
- Só PIX. Não há cartão nem parcelamento.

**Distância:** é exatamente o cenário que o documento aponta como risco regulatório e tributário (valor integral transitando pela conta do CAPI). Alinhar exige construir a integração de marketplace do Mercado Pago e mudar o cadastro do guia.

### 2.2 Retenção e repasse

**Documento:** repasse integral depois da realização do serviço, com prazo definido (D+1 ou D+2). O 50/50 só se justifica com custos antecipados do guia.

**Plataforma hoje:**

- Existe o modelo `Payout` no banco, com `amount`, `platformFee` e `status` (`apps/api/prisma/schema.prisma:406-424`). Nenhum código o usa.
- Não há taxa da plataforma em lugar nenhum: `Booking.amount` é o preço do guia (`booking.service.ts:154`).
- **Nenhum código marca uma reserva como `CHECKED_IN`, `COMPLETED` ou `NO_SHOW`.** Os status existem no banco e nas telas, mas nada os grava. Não há check-in, leitura de voucher nem job por horário.
- Não há data de conclusão. Os únicos campos de tempo utilizáveis são `DepartureSlot.startsAt` e a duração do roteiro.
- Os painéis mostram faturamento bruto, sem desconto de taxa.

**Distância:** antes de qualquer regra de repasse, falta o evento que confirma o passeio. Hoje a avaliação pelo turista em `/minha-conta` exige `COMPLETED`, que nunca acontece.

**Divergência com decisão anterior:** o spec de prontidão (seção 9) registrava "provável repasse em duas metades". O documento recomenda repasse integral depois do passeio. Ver decisão R2 na seção 4.

### 2.3 Cancelamento e reembolso

**Documento:** separar arrependimento em 7 dias (reembolso integral) de cancelamento próximo ao passeio (retenção escalonada); política única da plataforma; cancelamento pelo guia com reembolso integral e penalidade; comissão devolvida quando o turista é reembolsado.

**Plataforma hoje — o que o código faz** (`apps/api/src/modules/bookings/routes/cancel.route.ts:67-79`):

- Nos 7 dias depois de **criar a reserva**, o turista cancela a qualquer momento até o início do passeio.
- Depois dos 7 dias, só cancela com 24h ou mais de antecedência. Com menos de 24h o cancelamento é **bloqueado**.
- Todo estorno é de 100% (`payment.service.ts:155-171`). Não existe estorno parcial.
- Cancelamento pelo guia, pela operadora ou pela plataforma: sempre 100%. Não registra motivo, não aplica penalidade, e o cancelamento de uma reserva avulsa pelo painel não envia e-mail ao turista.

**Plataforma hoje — o que os textos prometem:**

| Texto                                         | Promessa                                                                                                             |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Termos (`apps/web/app/termos/page.tsx:53-62`) | 7 dias depois da **confirmação do pagamento**: 100%. Depois: até 48h, 80%; até 24h, 50%; menos de 24h, sem reembolso |
| E-mail de reserva criada                      | "Caso precise cancelar (até 24h antes da partida)"                                                                   |
| E-mail de cancelamento pelo turista           | Não diz se houve reembolso nem de quanto                                                                             |
| E-mail de cancelamento pela operadora         | "O valor pago foi estornado integralmente"                                                                           |

**Distância:**

- Os termos prometem percentuais que o código não aplica, e permitem cancelar com menos de 24h (sem reembolso) quando o código bloqueia.
- O prazo de 7 dias conta de eventos diferentes nos termos e no código.
- A regra do código é uma política única da plataforma, como o documento recomenda. Falta decidir os percentuais e fazer termos, e-mails e código dizerem a mesma coisa.
- Não há status nem fluxo para não comparecimento, força maior ou reagendamento. Os e-mails oferecem reagendar "entrando em contato", sem regra.
- Penalidade ao guia que cancela: não existe.

### 2.4 Tributos e notas fiscais

**Documento:** o CAPI emite NFS-e só sobre a comissão; o guia emite sobre o serviço; o split sustenta esse enquadramento.

**Plataforma hoje:** não há nota fiscal, recibo, razão social nem CNPJ do CAPI em nenhuma tela ou e-mail. O e-mail de confirmação é assinado "Equipe CAPI" e não diz quem presta o serviço.

**Distância:** sem taxa e sem split, não há comissão para faturar. A parte de código vem depois das decisões tributárias; o que dá para adiantar é identificar o prestador (guia ou operadora) no e-mail de confirmação e o CAPI como intermediário.

### 2.5 Contrato de intermediação com os guias

**Documento:** contrato essencial, cobrindo natureza da relação, comissão, repasse, responsabilidade, cancelamento, regresso em chargeback, obrigações fiscais e consequências do descumprimento.

**Plataforma hoje:** não existe contrato do guia. O cadastro de guia (`apps/web/app/cadastro/guia/page.tsx`) não tem checkbox, link para os termos nem aceite destacado. O banco não tem campo de aceite, data ou versão de termo.

**Distância:** a redação é da assessoria. O que cabe ao código é o mecanismo: aceite com checkbox próprio, registro de data e versão, e bloqueio de quem não aceitou.

### 2.6 Temas complementares

**6.1 Cadastur.**

- Existe: o guia envia tipo de credencial (Cadastur ou ICMBio) e um comprovante; a equipe da plataforma aprova ou recusa (`platform-guides.routes.ts:225-293`). O número da credencial é **opcional**.
- Não existe: consulta a registro externo, data de validade, revalidação periódica, e forma de suspender um guia já aprovado.
- O site anuncia "guias certificados e verificados". A verificação é um comprovante conferido à mão.

**6.2 MEI/CNPJ.** O guia informa só CPF, validado apenas pelo formato (11 dígitos, sem conferir os dígitos verificadores). Não há CNPJ, MEI nem distinção entre pessoa física e jurídica.

**6.3 Responsabilidade solidária.** Existem avaliações e depoimentos ligados a reservas reais. Não existem denúncia de guia, moderação de avaliações, suspensão, advertência nem contagem de cancelamentos por guia.

**6.4 Termos do turista.** Há um único termo, curto, para turista, guia e operadora. Ele não trata de taxa, repasse, não comparecimento, reagendamento, cancelamento pelo guia, canal de disputa nem identifica a empresa (razão social, CNPJ). Na reserva e no cadastro de conta não há checkbox nem link para os termos.

**6.5 Chargeback.** O webhook trata só `approved`, `cancelled` e `rejected`. Os status `refunded`, `charged_back` e `in_mediation` são ignorados (`webhooks.routes.ts:422-434`). Com PIX não há chargeback de cartão, mas há devolução pelo MED do PIX, que chegaria por esses status.

**6.6 LGPD.**

- Existe: CPF guardado como hash; comprovantes de guia em bucket privado; banner de consentimento que segura PostHog e Meta Pixel; rotas de exportar e de anonimizar a conta na API; corpo e query das requisições fora do Sentry da API.
- Não existe: tela que chame as rotas de exportar e excluir; política de retenção em código (a política publicada promete 5 anos e 12 meses, nada apaga); exclusão do comprovante do guia e dos dados de `GuideProfile` na anonimização; forma de revogar o consentimento de cookies; filtro de dados pessoais no Sentry do web.
- A política não nomeia a hospedagem (Railway), não identifica o controlador e usa um e-mail pessoal como canal do encarregado.

## 3. Já corrigido em 2026-12-05

Quatro erros de fato nos textos publicados, que não dependiam de decisão:

| Arquivo                                      | Antes                                                                           | Depois                                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `apps/web/src/components/layout/Footer.tsx`  | Link "Privacidade" apontava para `/privacidade`, que não existe                 | Aponta para `/politica-privacidade`                                                                |
| `apps/web/app/termos/page.tsx`               | "O CPF é armazenado de forma criptografada e nunca compartilhado com terceiros" | Diz que só um código derivado é guardado e que o número vai ao Mercado Pago para emitir a cobrança |
| `apps/web/app/politica-privacidade/page.tsx` | Dados coletados: "nome, e-mail, telefone"                                       | Inclui CPF, credencial do guia e CNPJ da operadora                                                 |
| `apps/web/app/politica-privacidade/page.tsx` | Mercado Pago: "PIX e cartão"                                                    | "PIX (recebe o e-mail e o CPF de quem paga)"                                                       |

Os percentuais de reembolso dos termos **não** foram mexidos: dependem da decisão R3.

## 4. Decisões que destravam o resto

| #   | Decisão                                                          | O que o documento recomenda                                                      | O que bloqueia                                         |
| --- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------ |
| R1  | Conta do Mercado Pago obrigatória no cadastro do guia, com split | Sim, obrigatória                                                                 | Todo o trabalho de recebimento, taxa e repasse         |
| R2  | Quando o guia recebe                                             | Integral depois do passeio, D+1 ou D+2                                           | Regra de liberação; substitui o "duas metades" do spec |
| R3  | Faixas de reembolso por antecedência                             | Política única; exemplo "100% até X dias, 50% até Y, zero em não comparecimento" | Termos, e-mails, estorno parcial no código             |
| R4  | O que confirma que o passeio aconteceu                           | Pergunta aberta: check-in, confirmação do turista ou decurso de prazo            | Repasse, avaliações, não comparecimento                |
| R5  | Guia precisa de MEI ou CNPJ                                      | Exigir                                                                           | Cadastro do guia                                       |
| R6  | Taxa da plataforma (D1 do spec)                                  | Não trata do valor                                                               | Split e NFS-e da comissão                              |
| R7  | Penalidade ao guia que cancela                                   | Queda de ranking, multa, suspensão na reincidência                               | Contrato e código de penalidade                        |

R3 é a decisão D2 do spec de prontidão; R6 é a D1.

## 5. Ordem sugerida de trabalho

Em grupos pequenos, um por vez, como nos grupos do spec de prontidão. Os três primeiros não dependem do advogado.

| Grupo | Conteúdo                                                                                                                                                   | Depende de                                                           |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| J1    | Conclusão do passeio: check-in pelo guia e fechamento automático por horário; status `COMPLETED` e `NO_SHOW` passam a existir de verdade                   | R4                                                                   |
| J2    | Aceite de termos: checkbox na reserva, no cadastro de turista, de guia e de operadora; data e versão gravadas                                              | Nada (os textos podem ser trocados depois)                           |
| J3    | Coerência do cancelamento: motivo e autor do cancelamento gravados; e-mail ao turista quando o guia cancela pelo painel; e-mails dizendo o valor devolvido | Nada                                                                 |
| J4    | Política de reembolso: faixas no código, estorno parcial, termos e e-mails iguais                                                                          | R3                                                                   |
| J5    | Regularidade do guia: número e validade da credencial obrigatórios, aviso de vencimento, suspensão de guia aprovado, MEI ou CNPJ                           | R5                                                                   |
| J6    | LGPD: tela de exportar e excluir conta, exclusão do comprovante, revogar cookies, retenção                                                                 | Nada                                                                 |
| J7    | Devolução fora do fluxo: tratar `refunded`, `charged_back` e `in_mediation` no webhook                                                                     | Nada                                                                 |
| J8    | Split, taxa e repasse                                                                                                                                      | R1, R2, R6, resposta do comercial do Mercado Pago e parecer jurídico |
| J9    | Textos finais: termos do turista, termos e contrato do guia, política de privacidade                                                                       | Assessoria jurídica                                                  |

J8 é o maior e o único que muda o modelo de dinheiro. Os grupos 7 a 12 do spec de prontidão continuam valendo; J4 substitui o item de reembolso do grupo 7, e J6 se soma ao grupo 8.

## 6. Perguntas do documento que o código ajuda a responder

- **"Quem executa operacionalmente o estorno?"** Hoje, a plataforma, pela API do Mercado Pago, com o token da própria conta. Com split, o estorno passa a envolver a parte do guia.
- **"A ferramenta de split permite reter e liberar de forma programada?"** Não verificado. É a pergunta a levar ao comercial do Mercado Pago, já listada no spec.
- **"Quais meios de pagamento serão aceitos?"** Hoje só PIX. Cartão traz o chargeback de volta para a discussão.
- **"Qual evento confirma a realização do serviço?"** Hoje nenhum existe no sistema.
