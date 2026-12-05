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

### 4.1 Respostas do dono em 2026-12-05

| Nº  | Resposta do dono                                                                            | Situação                                       |
| --- | ------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| R1  | Conta do Mercado Pago **não** é obrigatória para o guia. Diverge do documento jurídico      | Decidido; forma do repasse em aberto (ver 4.2) |
| R2  | Repasse integral, depois do fim do passeio                                                  | Decidido                                       |
| R3  | Seguir padrão de mercado                                                                    | Proposta em 4.4, aguarda confirmação           |
| R4  | Check-in com código de confirmação do turista, no estilo do código de entrega do iFood      | Decidido; desenho em 4.3                       |
| R5  | Pediu pesquisa sobre MEI, CNPJ e CPF                                                        | Pesquisa em 4.5, aguarda decisão               |
| R6  | Taxa por cima do preço do guia: o guia anuncia x e recebe x; o turista paga x mais 5% ou 7% | Modelo decidido; falta escolher 5% ou 7%       |
| R7  | Haverá sistema de punição ao guia                                                           | Proposta em 4.4, aguarda confirmação           |

### 4.2 Repasse sem conta obrigatória no Mercado Pago

| Caminho | Como funciona                                                                                                                              | O que exige do guia                | Ponto fraco                                                                                                                                                                                 |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A       | O valor entra inteiro na conta da plataforma (como hoje). Depois do passeio, a plataforma faz um PIX de x para a chave do guia             | Só uma chave PIX no cadastro       | A plataforma guarda dinheiro de terceiro. É o cenário que o documento jurídico queria evitar: enquadramento no Banco Central e risco de o valor inteiro ser lido como receita da plataforma |
| B       | Trocar o provedor de pagamento por um com subcontas (ex.: Asaas). A plataforma cria a subconta do guia por API; o split já separa x e taxa | Dados e documentos para a subconta | Troca de provedor inteira. No Asaas, período de avaliação limita a 10 subcontas e R$ 2.000 em cobranças por subconta; modelo a combinar com o gerente de contas                             |
| C       | Misto: split para quem tem conta no Mercado Pago, caminho A para os demais                                                                 | Opcional                           | Dois fluxos de dinheiro para manter e testar                                                                                                                                                |

Recomendação técnica: caminho A no lançamento, com o repasse feito à mão pelo dono a partir de uma lista de repasses no painel (o modelo `Payout` já existe no banco), e caminho B quando o volume justificar. O caminho A só deve ir ao ar depois de o advogado e o contador confirmarem o enquadramento e a forma de contabilizar o valor de terceiros.

Não verificado: se o Mercado Pago oferece envio de PIX por API para chave de terceiros; se o Asaas aceita subconta em CPF.

### 4.3 Conclusão do passeio com código

1. Reserva paga gera um código curto (4 dígitos), visível ao turista na tela da viagem e no e-mail de confirmação.
2. No encontro, o turista diz o código e o guia digita no painel. A reserva vira `CHECKED_IN`.
3. Passado o horário de fim do slot, a reserva com check-in vira `COMPLETED` sozinha.
4. O repasse entra na lista no dia seguinte ao fim, se o turista não abriu reclamação.
5. Sem código digitado: o guia pode marcar não comparecimento depois do horário de início mais tolerância; o turista é avisado e tem prazo para contestar. Se ninguém marcar nada, a reserva fecha como concluída 48 horas depois do fim, salvo reclamação.

### 4.4 Cancelamento e punição (proposta)

Padrão encontrado: Viator devolve 100% até 24 horas antes e nada depois (cerca de 85% dos produtos); Airbnb Experiências devolve 100% até 24 horas antes (72 em alguns casos), devolve tudo quando o anfitrião cancela e pode cobrar do anfitrião 20% do valor da reserva e bloquear a data.

Proposta para o turista (R3), igual ao que o código já faz hoje:

- 100% até 24 horas antes do início;
- 100% em até 7 dias da compra, enquanto o passeio não começou (direito de arrependimento);
- nada com menos de 24 horas ou em não comparecimento; o guia recebe x;
- 100% sempre que o guia cancelar ou o passeio não acontecer.

Com isso não há estorno parcial: J4 vira só ajuste dos termos e dos e-mails.

**Art. 49 do CDC (direito de arrependimento).** Compra pela internet dá 7 dias para desistir, com devolução imediata de tudo o que foi pago. O CDC não tem exceção para serviço com data marcada (a União Europeia tem; o Brasil não). Para hospedagem os tribunais aplicam o art. 49 normalmente; para passagem aérea há divergência por causa da Resolução 400 da ANAC; para passeio não foi achado julgado específico. Regras que decorrem disso:

- dentro de 7 dias da compra e antes do início do passeio, a devolução é de 100% mesmo com menos de 24 horas para o passeio; a regra das 24 horas só vale depois desses 7 dias;
- "tudo o que foi pago" inclui a taxa da CAPI; a tarifa do provedor fica como custo da CAPI;
- a desistência dentro dos 7 dias não gera ponto de punição para ninguém e o guia não recebe;
- o prazo deve contar da confirmação do pagamento; o código conta de `booking.createdAt`, que é anterior e encurta o prazo do turista em até 30 minutos;
- o Decreto 7.962/2013, art. 5º, exige meio claro para desistir pelo mesmo canal da compra e confirmação imediata do pedido: botão de cancelar na tela da viagem e e-mail de confirmação (J3);
- pergunta ao advogado: o turista pode desistir depois de o passeio acontecer, ainda dentro dos 7 dias? Enquanto não houver resposta, o repasse sai no maior entre "dia seguinte ao fim do passeio" e "8º dia depois da compra". Na Conta Escrow do Asaas isso é só a data de liberação.

Fontes: https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm ; https://planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm ; https://www.tjdft.jus.br/consultas/jurisprudencia/jurisprudencia-em-temas/cdc-na-visao-do-tjdft-1/prestacao-de-servico-de-transporte-aereo-parte-i-1/direito-de-arrependimento-nos-contratos-de-transporte-aereo-tema-controverso ; https://jus.com.br/artigos/51427/do-direito-de-arrependimento-nas-reservas-de-vagas-em-hoteis-feitas-fora-do-estabelecimento-comercial

Proposta para o guia (R7), pontos em janela de 90 dias:

| Evento                                         | Pontos |
| ---------------------------------------------- | ------ |
| Cancelar com 7 dias ou mais de antecedência    | 0      |
| Cancelar entre 7 dias e 48 horas               | 1      |
| Cancelar com menos de 48 horas ou não aparecer | 2      |

| Pontos acumulados | Consequência                                  |
| ----------------- | --------------------------------------------- |
| 2                 | Aviso e perda de posição na busca por 30 dias |
| 3                 | Suspensão de novas reservas por 15 dias       |
| 4                 | Perfil suspenso até revisão do administrador  |

Cancelamento por motivo de força maior comprovado (clima, fechamento do parque, doença) é abonado pelo administrador. Multa em dinheiro descontada do repasse seguinte fica para depois do contrato do guia.

### 4.5 Como o guia recebe: MEI, CNPJ ou CPF

- Guia de turismo pode ser MEI (CNAE 7912-1/00, "guia de turismo independente"). O Cadastur é obrigatório tanto para pessoa física quanto para MEI.
- Empresa que paga autônomo pessoa física precisa reter INSS (11%) e, conforme o valor, imposto de renda, com recibo de pagamento a autônomo. A contribuição patronal de 20% não foi confirmada nas fontes.
- No caminho A o dinheiro sai da conta da plataforma. Pagar a CPF por essa conta é a combinação de maior risco: pode ser lida como contratação de autônomo pela plataforma. Com MEI ou CNPJ o guia emite a própria nota ao turista e a plataforma só emite nota da taxa.
- Não verificado: se condutor credenciado pelo ICMBio (que não é guia do Cadastur) tem CNAE permitido no MEI.

Recomendação: exigir MEI ou CNPJ para receber repasse, salvo se o contador liberar CPF.

### 4.6 Taxa por cima (R6)

Guia anuncia x. Turista paga x mais a taxa; o preço mostrado na busca e na página do roteiro já é o total. Exemplo com x = R$ 200, supondo tarifa de PIX do Mercado Pago perto de 1% (conferir no painel):

| Taxa | Turista paga | Tarifa do PIX (aprox.) | Sobra para a plataforma, antes de imposto |
| ---- | ------------ | ---------------------- | ----------------------------------------- |
| 5%   | R$ 210,00    | R$ 2,10                | R$ 7,90                                   |
| 7%   | R$ 214,00    | R$ 2,14                | R$ 11,86                                  |

No código: `Booking.amount` passa a ser o total; valor do guia e taxa gravados na reserva no momento da compra; `Payout.platformFee` passa a ser usado.

### 4.7 Fontes da pesquisa

- MEI e Cadastur: https://bibliotecas.sebrae.com.br/chronus/ARQUIVOS_CHRONUS/IDEIAS_DE_NEGOCIO/PDFS/ideia-de-negocio_mei--guia-de-turismo.pdf ; https://www.gov.br/pt-br/servicos/cadastrar-se-como-guia-de-turismo ; https://www.contabilizei.com.br/contabilidade-online/atividades-mei-tabela/
- Pagamento a autônomo: https://www.mercadopago.com.br/blog/quem-paga-inss-rpa ; https://www.contabilizei.com.br/contabilidade-online/calculo-rpa-recibo-pagamento-autonomo/
- Subcontas e split: https://docs.asaas.com/docs/criacao-de-subcontas ; https://docs.asaas.com/docs/faq-do-split ; https://blog.asaas.com/split-de-pagamento/ ; https://docs.pagar.me/reference/split-1 ; https://www.mercadopago.com.br/developers/pt/docs/split-payments/split-1-1/integration-configuration/integrate-marketplace
- Banco Central: https://www.normasbrasil.com.br/norma/resolucao-522-2025_486238.html ; https://normativos.bcb.gov.br/Votos/BCB/2025159/Voto_do_BC_159_2025.pdf
- Cancelamento: https://partnerresources.viator.com/travel-commerce/merchant/cancellation-policies/ ; https://www.airbnb.com/help/article/2039 ; https://es.airbnb.com/help/article/2972

### 4.8 Duas opções de recebimento: Mercado Pago e Asaas

Pedido do dono em 2026-12-05: manter as duas opções. Leitura adotada: o guia escolhe no cadastro como quer receber; a cobrança do turista sai pelo provedor escolhido pelo guia daquele roteiro.

| Ponto                        | Mercado Pago (split 1:1)                                                            | Asaas (subconta + split + Conta Escrow)                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| O guia precisa               | Ter conta no Mercado Pago e autorizar a CAPI (OAuth)                                | Nada fora da CAPI: a plataforma cria a subconta por API; o guia completa a documentação                                           |
| Taxa da CAPI                 | `application_fee` no `/v1/payments`                                                 | `split` com `fixedValue` para o guia; a sobra fica na conta da CAPI                                                               |
| Tarifa do provedor           | Descontada do vendedor (o guia), antes da comissão da CAPI                          | `percentualValue` é calculado sobre o valor líquido; usar `fixedValue` = x garante que o guia recebe x                            |
| Segurar até o fim do passeio | Não documentado; liberação passa pelo executivo comercial                           | Conta Escrow por subconta: `daysToExpire` como teto, liberação manual em `POST /v3/escrow/{id}/finish` quando o turista confirmar |
| Reembolso                    | Dividido entre guia e CAPI; se o guia não tem saldo, a CAPI só devolve a parte dela | Estorno da cobrança reverte os splits                                                                                             |
| Custo extra                  | Nenhum conhecido                                                                    | Mensalidade da Conta Escrow por subconta (valor só no painel de taxas); `isFeePayer` define quem paga                             |
| Limites iniciais             | Nenhum conhecido                                                                    | Período de avaliação: até 10 subcontas, R$ 2.000 por subconta, 60 dias, até a homologação                                         |
| Exigência da conta da CAPI   | Conta de integrador                                                                 | Conta principal em CNPJ; split precisa ser habilitado no painel (Integrações > Segurança)                                         |

Consequência: só o Asaas cumpre hoje, por documentação, "o guia recebe depois do passeio" sem a CAPI guardar o dinheiro. No Mercado Pago, sem a liberação combinada com o comercial, o guia recebe na hora do PIX e o check-in não segura o repasse.

Próximos passos, em ordem:

1. Dono: abrir conta Asaas em CNPJ, criar conta no sandbox, perguntar ao gerente de contas: modelo BaaS ou não-BaaS, subconta em CPF e em MEI, valor da mensalidade da Conta Escrow, tarifa do PIX recebido, prazo de homologação.
2. Dono: perguntar ao comercial do Mercado Pago se o split 1:1 aceita PIX e se a liberação ao vendedor pode ficar retida até a CAPI confirmar.
3. Dono: levar ao contador e ao advogado o desenho (CAPI recebe só a taxa; guia recebe pelo provedor) e a pergunta sobre guia em CPF.
4. Código, grupo J1 (independe das respostas): código de check-in e status `CHECKED_IN`, `COMPLETED`, `NO_SHOW`.
5. Código, grupo J8a: preço com taxa por cima (valor do guia e taxa gravados na reserva) e camada de provedor de pagamento, com o Mercado Pago atual como primeira implementação.
6. Código, grupo J8b: Asaas no sandbox (subconta, split, Conta Escrow, webhook, liberação no check-in).
7. Código, grupo J8c: Mercado Pago split (OAuth do guia, `application_fee`), só se o comercial responder bem ao passo 2.

Fontes: https://docs.asaas.com/docs/split-de-pagamentos ; https://docs.asaas.com/docs/faq-do-split ; https://docs.asaas.com/docs/criacao-de-subcontas ; https://docs.asaas.com/docs/faq-periodo-de-avaliacao ; https://docs.asaas.com/docs/introducao-conta-escrow ; https://docs.asaas.com/docs/desbloqueio-dos-valores ; https://docs.asaas.com/docs/cobrança-da-taxa-por-subconta-configurada ; https://docs.asaas.com/docs/transferencias ; https://www.mercadopago.com.br/developers/pt/docs/split-payments/landing ; https://www.mercadopago.com.br/developers/pt/docs/split-payments/split-1-1/integration-configuration/integrate-marketplace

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
