# Handoff — Prontidão para Produção da CAPI

> **Substituído em 2026-12-04** por `docs/superpowers/2026-12-04-handoff-prontidao-producao.md` no que diz respeito a estado e pendências (seções 0, 3, 6 e 8). As seções 5, 7 e 9 continuam valendo como referência.

**Data da sessão:** 2026-12-01
**Para retomar:** abra este arquivo em uma nova sessão e diga "continuar a partir do handoff de 2026-12-01". Tudo o que a próxima sessão precisa está aqui e nos dois arquivos da seção 2.
**Estado:** discussão de desenho (brainstorming) em andamento. **Nenhum código de produto foi alterado.** O documento de desenho existe, mas ainda **não foi aprovado** e está desatualizado em três pontos (seção 6).

---

## 0. AVISO — a auditoria rodou em um checkout desatualizado

A auditoria, as medições e o documento de desenho foram feitos sobre o commit `22a7e6a` (2026-11-22). Ao dar push, descobrimos que `origin/main` estava **33 commits à frente** (trabalho de 25 a 27/11 feito em outra máquina, até `296ddff`). Pelas mensagens de commit, vários achados já foram tratados lá, por exemplo:

- `226a314` fluxos de pagamento/reembolso, corte de horário de reserva, hardening de segurança;
- `f3008ec` página de cancelamento, repagamento com CPF, headers internos do proxy;
- `22e0b3b` e `64a788e` `prisma.config.ts` e `next.config.ts` na imagem, `trustProxy`;
- `82d7fb5` `NEXT_PUBLIC_*` como build args;
- `0a090db` relação `affiliations`;
- `bcceb0d` preço por grupo e valor gravado na reserva;
- `c3e59d4`, `2a7e844`, `84c6b8a` alterações de guia em roteiros passam por aprovação da equipe.

**Primeiro passo ao retomar:** revalidar cada bloqueador e cada item M1/M2 contra o `main` atualizado antes de aprovar o desenho. Nada do que está neste documento sobre "o código faz X" foi conferido no código novo. O diagnóstico de arquitetura e as pesquisas de mercado (seção 7) não dependem disso.

Também reconciliar: em 27/11 foi implementada aprovação de roteiros pela equipe, e em 01/12 o dono decidiu que verificado publica sem aprovação prévia.

## 1. O que foi pedido e o que foi feito

1. **Pedido 1:** verificar se o site está pronto para produção (arquitetura, segurança, back, front, infra, observabilidade, lógica de negócio, gateways de pagamento).
   - Feito: auditoria com 8 agentes em paralelo, só leitura, mais typecheck, lint, build e testes rodados na working tree.
   - Resultado: **não está pronto.** 154 achados (12 bloqueadores, 38 altos, 54 médios, 50 baixos).
2. **Pedido 2:** discutir os achados, decidir como corrigir, e avaliar se a plataforma virou uma "bola de lama", pelos fundamentos de _Fundamentals of Software Architecture_ (Richards e Ford).
   - Feito: três medições (modularidade da API, histórico git, estrutura do web e contrato web↔API) e pesquisa na web dos conceitos do livro.
   - Resultado: **não é bola de lama.** É um monólito modular com dívida concentrada em dois focos (seção 4).
3. **Brainstorming:** o dono definiu o que é "pronto", escolheu o caminho de correção e pediu quatro pesquisas de mercado (gateways de repasse, taxa, reembolso, moderação de roteiros). Todas foram feitas (seção 7).

## 2. Arquivos criados nesta sessão

| Arquivo                                                          | O que é                                                                                                                                                                                                                    |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/superpowers/2026-12-01-handoff-prontidao-producao.md`      | Este documento                                                                                                                                                                                                             |
| `docs/superpowers/specs/2026-12-01-prontidao-producao-design.md` | Documento de desenho do caminho A, com os itens M0, M1-01 a M1-29 e M2-01 a M2-13. **Não aprovado; precisa das atualizações da seção 6**                                                                                   |
| `docs/superpowers/audits/2026-12-01-auditoria-prontidao.md`      | Registro consolidado da auditoria: os 154 achados com arquivo, linha, defeito e correção sugerida; tabela de variáveis de ambiente; lista do que conferir nos painéis; resumo das medições; resumo da pesquisa de gateways |

Observação: `.planning/` está no `.gitignore`, por isso o registro da auditoria foi colocado em `docs/superpowers/audits/` e não em `.planning/audits/`.

## 3. Resultado das verificações executadas (working tree = commit `22a7e6a`)

As "alterações não commitadas" em `apps/` que o `git status` mostra são só diferença de fim de linha; o conteúdo é igual ao último commit.

| Verificação | API                                      | Web                                                 |
| ----------- | ---------------------------------------- | --------------------------------------------------- |
| Typecheck   | passou                                   | passou (depois que o build regenerou `.next/types`) |
| Lint        | passou, 19 avisos                        | **falhou: 25 erros**, 12 avisos                     |
| Build       | não rodado (typecheck usa o mesmo `tsc`) | passou                                              |
| Testes      | **falhou: 5 de 732**                     | não rodado                                          |

Os 5 testes vermelhos estão em `apps/api/src/__tests__/self-service.test.ts` (repagamento): o schema exige `cpf` e os testes não enviam, então tudo responde 400.

## 4. Diagnóstico de arquitetura

**Não é bola de lama.** Números:

- API: 21 módulos por funcionalidade, 0 ciclos de dependência, 11 de 420 ligações possíveis entre módulos.
- Web: rotas organizadas por público, design system `capi` isolado e usado em 68 arquivos, guard central no middleware.

**A dívida está em dois focos:**

| Foco                            | Causa                                                                                                                                                                                                                                        | Sintoma                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Reserva, vaga e pagamento (API) | Regra copiada em vários lugares, sem teste com banco real. `Booking.status` é escrito em 10 pontos de 3 módulos (4 sem guarda); "liberar vaga" tem 5 cópias diferentes; preço recalculado em 6 lugares; a reserva não guarda o valor cobrado | Corridas, overbooking, pagamento sem confirmação                             |
| Fronteira web↔API               | Sem tipo nem schema compartilhado (`Booking` tem 9 formatos em 9 arquivos), 5 formas de chamar a API, 39 arquivos engolem erro e devolvem lista vazia, nenhum teste ponta a ponta                                                            | 12 quebras de contrato em 9 arquivos; autoatendimento quebrado; telas vazias |

**Outros fatos do histórico git** (758 commits, março a novembro de 2026):

- 80% das chamadas ao banco estão dentro dos handlers de rota; só 5 dos 21 módulos têm algum service.
- Correções são 28% dos commits; a taxa oscila entre 28% e 42% desde maio, sem crescimento contínuo.
- 97% das correções em código entraram sem teste no mesmo commit.
- Corrida de vaga e autorização em reservas foram corrigidas repetidamente de abril a novembro.
- 10 das 37 migrations são correção de deriva ou reversão.
- Só 2 commits de refatoração em 745.
- `CLAUDE.md` e `.planning/STATE.md` estão de 2 a 6 meses atrás do código (o `CLAUDE.md` ainda diz "pronto para iniciar a Fase 1" e lista 4 módulos; hoje são 21, e a role ATENDENTE não existe mais).

## 5. Decisões já tomadas pelo dono

**O que é "pronto":**

1. cadastro fácil e simples de guias;
2. monitoramento pela equipe de produção;
3. cargos de admin para conferência de destinos e roteiros;
4. reserva fácil, segura, prática e intuitiva para o turista;
5. repasse fácil, seguro e rápido para o guia, com a taxa da plataforma paga pelo turista e o guia recebendo o valor dele inteiro.

**Situação e prazo:**

- Nenhuma reserva paga de verdade aconteceu até hoje.
- Apresentação oficial para guias e instituições até o Natal de 2026; lançamento logo depois.

**Caminho de correção: A — corrigir achado por achado, no lugar.**

- O caminho B (reconstruir o núcleo de reserva/pagamento e o contrato web↔API) foi recomendado pelo assistente e não foi o escolhido.
- A escolha chegou como uma mensagem contendo só o texto do caminho A colado. Vale reconfirmar em uma frase ao retomar.
- Para compensar o risco de A (recorrência), o desenho exige: teste que reproduz o defeito antes de cada correção, um achado por mudança, e um arquivo de teste de integração com banco real para as corridas de vaga.

**Repasse ao guia (vai para um desenho separado, depois):**

- O guia define o preço e recebe esse valor inteiro; a taxa é somada por cima.
- Repasse em duas metades, a combinar com os guias: metade antes, metade no passeio.
- A primeira metade só sai depois que o turista não pode mais pedir reembolso integral.

**Roteiros:** operadora ou guia verificado publica sem aprovação prévia de admin; a equipe só intervém em caso de violação das regras da plataforma.

**Números para a taxa:** verba de marketing de cerca de R$ 500 por mês; reserva média de R$ 300 (diária de guia e roteiro).

**Reembolso:** alinhar ao que o mercado pratica.

## 6. O que está pendente — começar por aqui

### 6.1 Três confirmações do dono

1. **Taxa de 10% no lançamento.** Conta na seção 7.2: com 10%, a meta é 40 a 45 reservas pagas no terceiro mês.
2. **Regra de reembolso nova, no lugar das faixas de 100/80/50%:**

   | Situação                                                | Reembolso ao turista              |
   | ------------------------------------------------------- | --------------------------------- |
   | Turista cancela até 24h antes do passeio                | 100%, incluindo a taxa de serviço |
   | Turista cancela com menos de 24h ou não aparece         | Sem reembolso; a vaga é liberada  |
   | Guia ou plataforma cancela, ou o tempo impede o passeio | 100%, incluindo a taxa, sempre    |

   Consequência para o repasse: a primeira metade sai quando a janela de cancelamento fecha (24h antes do passeio) e a segunda no passeio.

3. **Roteiros, divisão por marco:** no Natal, Cadastur exigido na verificação, verificado publica direto, e admin pode pausar um roteiro com motivo obrigatório. No lançamento, botão de denunciar, fila de moderação, registro de cada ação e página de regras.

### 6.2 Atualizar o documento de desenho depois das confirmações

Em `docs/superpowers/specs/2026-12-01-prontidao-producao-design.md`:

- **M2-01** ainda cita as faixas de 100/80/50% → trocar pela regra de 24h, incluindo a devolução da taxa e a reescrita de `apps/web/app/termos/page.tsx`.
- **M2-05** → a reserva grava preço do guia, taxa da plataforma (percentual e valor) e total; o preço exibido ao turista é sempre o total, com a taxa detalhada no checkout.
- **Seção 10** (pergunta em aberto sobre conferência de roteiros) → substituir pela regra decidida; acrescentar ao Marco 1 a exigência de Cadastur na verificação e a pausa de roteiro pelo admin, e ao Marco 2 a denúncia, a fila e a página de regras.
- **Seção 8, repasse** → trocar "primeira metade depois do prazo de arrependimento" por "primeira metade 24h antes do passeio"; remover a proposta sobre reservas a menos de 7 dias.
- Regras de reembolso que o revisor perguntou e que a regra nova resolve: cancelamento pelo guia ou equipe é sempre 100%; menos de 24h permite cancelar sem reembolso (hoje o código proíbe com 422); o prazo conta do início do passeio, então não é preciso o campo de data de pagamento para isso.

### 6.3 Sequência depois disso

1. Dono aprova o documento de desenho.
2. Escrever o plano de implementação (skill `superpowers:writing-plans`) e só então começar a executar.

### 6.4 Ações do dono fora do código

- **Hoje: rotacionar a senha do Postgres no Railway.** A connection string está no commit `2241f18` (arquivo `query-db.mjs`), que está em `origin/main`. Depois, conferir se o repositório é público e ativar secret scanning.
- Conferir nos painéis: lista completa na seção 11 do registro da auditoria. Os mais urgentes: qual configuração e Dockerfile o Railway usa para a API; se o `prisma migrate deploy` rodou no último deploy; se o web está no Railway ou na Vercel; URL de webhook e tópico `payment` no Mercado Pago.
- Antes do lançamento, duas consultas: comercial do Mercado Pago (API de Payouts; split com PIX) e advogado (enquadramento no Banco Central de receber o valor integral e repassar; Cadastur da própria plataforma; "sem reembolso" nas últimas 24h; nota fiscal só sobre a taxa).
- Levar aos guias a proposta de repasse: metade 24h antes, metade no passeio.

## 7. Pesquisas de mercado feitas (01/12/2026)

Fontes marcadas como secundárias ou não confirmadas nos relatórios originais estão sinalizadas. A parte jurídica não substitui advogado nem contador.

### 7.1 Gateways para o repasse em duas etapas

- **Nenhum gateway** oferece "metade agora, metade na data do passeio" pronto. Em todos, a plataforma comanda as transferências.
- **Split do Mercado Pago (1:1, `application_fee`):** a documentação não confirma que funciona com PIX e não documenta retenção do valor do vendedor. O guia precisaria de conta Mercado Pago e OAuth.
- **Payouts do Mercado Pago (`/v1/payouts`):** a plataforma envia PIX por chave, com valor livre e data agendada. O guia só precisa de chave PIX. É a menor mudança a partir do que existe. Custos e limites não publicados; ida a produção passa pelo time de integrações.
- **Alternativas** (Asaas, Pagar.me, Woovi, Iugu, Zoop, Efí, Abacate Pay, Stripe): todas têm peças de retenção, nenhuma documenta as duas etapas, todas exigem trocar de gateway. Iugu e Abacate Pay só fazem reembolso total no PIX.
- **Regulação:** receber o valor inteiro na conta da plataforma e repassar é zona cinzenta. A dispensa de autorização por volume foi revogada (Res. BCB 80/2021 na redação da Res. 494/2025). O split por gateway licenciado tira o dinheiro da conta da plataforma, mas é esse modelo que não permite as duas etapas.
- **Proposta:** desenhar o extrato de dinheiro sem depender de gateway; manter Mercado Pago em sandbox para a apresentação; escolher o mecanismo depois das duas consultas da seção 6.4.

Fontes principais:

- https://www.mercadopago.com.br/developers/pt/docs/split-payments/split-1-1/integration-configuration/integrate-marketplace
- https://www.mercadopago.com.br/developers/pt/docs/payouts/overview
- https://www.mercadopago.com.br/developers/pt/docs/payouts/integration-configuration/money-transfers
- https://docs.asaas.com/docs/introducao-conta-escrow
- https://developers.woovi.com/docs/subaccount/how-to-withdraw-from-subaccount-using-api
- https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80

### 7.2 Taxa da plataforma

**Referências:**

| Modelo                                           | Exemplos                                                        | Percentual  |
| ------------------------------------------------ | --------------------------------------------------------------- | ----------- |
| Comissão tirada do fornecedor, embutida no preço | GetYourGuide, Viator (terceiros), Airbnb Experiências (oficial) | 20% a 30%   |
| Taxa paga pelo comprador, por cima               | Sympla (oficial)                                                | 10%         |
|                                                  | Airbnb hospedagem, taxa do hóspede (oficial)                    | 14% a 16,5% |
|                                                  | Workana, lado do cliente (secundário)                           | 4,5%        |

Não foi achada a taxa de nenhum marketplace brasileiro de guias locais.

**Custos que saem da taxa:** PIX de 0,99% sobre o total (Mercado Pago); imposto sobre a taxa de 6% (Simples, Anexo III, agência de turismo) ou 15,5% (Anexo V, intermediação), a definir com contador.

**Conta com os números do dono:**

- A cobrir por mês: R$ 900 = R$ 500 de marketing + cerca de R$ 400 de infraestrutura (estimativa do assistente; sem contador nem equipe).
- Sobra por reserva de R$ 300, com imposto de 6%:

  | Taxa | Turista paga | Sobra |
  | ---- | ------------ | ----- |
  | 8%   | R$ 324       | R$ 19 |
  | 10%  | R$ 330       | R$ 25 |
  | 12%  | R$ 336       | R$ 31 |
  | 15%  | R$ 345       | R$ 39 |

- Resultado do mês 3, depois dos R$ 900:

  | Reservas  | 8%      | 10%       | 12%       | 15%       |
  | --------- | ------- | --------- | --------- | --------- |
  | Baixo: 20 | −R$ 513 | −R$ 401   | −R$ 290   | −R$ 122   |
  | Médio: 40 | −R$ 126 | +R$ 97    | +R$ 320   | +R$ 655   |
  | Alto: 80  | +R$ 648 | +R$ 1.094 | +R$ 1.541 | +R$ 2.210 |

- Leitura: com 10% a meta é 40 a 45 reservas pagas no mês 3 (por exemplo, 10 guias com 4 reservas cada). No cenário baixo nenhuma taxa razoável empata. R$ 500 de tráfego pago trazem de 7 a 20 reservas (supondo clique entre R$ 0,50 e R$ 1,50, que é suposição, e conversão de cerca de 2%); o resto precisa vir dos guias e das instituições.

**Regras que entram no desenho:**

- O preço mostrado é sempre o total, com a taxa em destaque no checkout (Decreto 5.903/2006, arts. 2º, 3º e 10; Decreto 7.962/2013, art. 2º, IV; STJ sobre taxa de conveniência, por resumo).
- A taxa é devolvida no reembolso integral (Procon-MPMG multou a Sympla por reter a taxa no arrependimento).
- O percentual fica gravado em cada reserva, para poder mudar depois sem afetar reservas antigas.

Fontes principais:

- https://www.airbnb.com.br/help/article/1857
- https://www.sympla.com.br/plataforma-de-eventos-maior-do-brasil
- https://getyourguide.supply/join/how-much-does-getyourguide-charge
- https://dmcquote.com/guides/ota-supplier-commission-rates
- https://www.mercadopago.com.br/ferramentas-para-vender/check-out
- https://www2.camara.leg.br/legin/fed/decret/2006/decreto-5903-20-setembro-2006-545543-normaatualizada-pe.html
- https://www2.camara.leg.br/legin/fed/decret/2013/decreto-7962-15-marco-2013-775557-publicacaooriginal-139266-pe.html
- https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm

### 7.3 Reembolso

**Mercado:**

- Cancelamento grátis até 24h antes do início é o padrão de GetYourGuide, Viator e Airbnb Experiências; o prazo conta do início da atividade.
- Menos de 24h ou não comparecimento: sem reembolso nas três.
- Faixas percentuais só existem como política opcional do fornecedor (Viator "Custom").
- Fornecedor cancela: reembolso integral sempre. Airbnb cobra 20% do anfitrião; Viator mede a taxa de cancelamento (abaixo de 5% é "Good"); GetYourGuide cobra taxa e pode rescindir.
- Sympla: 7 dias após a compra, desde que até 48h antes do evento (fonte secundária).

**Lei:**

- CDC art. 49: 7 dias de arrependimento, sem exceção no texto para serviço com data marcada. Sem decisão específica sobre passeios; julgamento do STJ sobre passagens aéreas (iniciado em 18/11/2025) sem desfecho encontrado.
- STJ, REsp 1.580.278 (2018, por fonte secundária): multa por desistência de pacote turístico limitada a 20%; perda integral já foi considerada abusiva. É precedente de pacotes.
- Lei 11.771/2008, art. 27, §8º: multas de agências de turismo não podem exceder o valor do serviço.
- PIX: devolução iniciada em até 90 dias da transação (Res. BCB 103/2021, por cópia).
- Ponto para o advogado: reserva feita e cancelada dentro das últimas 24h, onde "sem reembolso" tem algum risco.

Fontes principais:

- https://www.getyourguide.com/c/general-terms-and-conditions
- https://www.viator.com/pt-BR/support/termsAndConditions
- https://partnerresources.viator.com/travel-commerce/merchant/cancellation-policies/
- https://www.airbnb.com.br/help/article/1593
- https://www.airbnb.com.br/help/article/2278
- https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm
- https://www.migalhas.com.br/quentes/444754/stj-discute-desistencia-de-passagens-aereas-compradas-pela-internet
- https://www.migalhas.com.br/quentes/286044/multa-penitencial-para-consumidor-que-desiste-de-viagem-e-limitada-a-20
- https://www.mpmg.mp.br/portal/menu/comunicacao/noticias/procon-mpmg-multa-sympla-por-retencao-de-taxa-de-conveniencia-apos-desistencia-de-compra-2C9F8A9B9BE83437019C483E6A283A31-00.shtml

### 7.4 Moderação de roteiros

**Mercado:**

- Plataformas de passeios revisam cada produto antes de publicar, mesmo de fornecedor verificado: GetYourGuide, Airbnb Experiências, Viator, Klook. Não foi achada nenhuma que declare "verificado publica sem revisão".
- Publicar direto e moderar depois é o padrão de marketplaces gerais (Mercado Livre, Etsy), com filtros automáticos.
- Sanções em escada: aviso com motivo, pedido de correção com o anúncio no ar, pausa, suspensão, remoção da conta. Nenhuma publica número fixo de advertências.
- Gatilhos de reavaliação: denúncias, queda de avaliação, cancelamentos pelo fornecedor, edição do anúncio.
- Regras típicas de anúncio: descrição e fotos verdadeiras, sem contato fora da plataforma, sem anúncio duplicado, licenças e seguro em dia, sem conteúdo discriminatório.

**Lei:**

- Lei 11.771/2008, art. 22, §6º (incluído pela Lei 14.978/2024): prestador divulgado por plataforma digital deve estar no Cadastur, sob pena de responsabilização do prestador e do canal de divulgação.
- STF, Temas 987 e 533 (26/06/2025): marketplaces respondem conforme o Código de Defesa do Consumidor.
- Se a própria plataforma se enquadra como "agência de turismo" e precisa de Cadastur: pergunta para advogado.

**Desenho proposto para a regra do dono:**

1. A verificação do guia ou operadora exige o número do Cadastur.
2. Roteiro de verificado publica na hora.
3. Botão de denunciar alimenta uma fila para os admins.
4. Admin pausa o roteiro com motivo obrigatório; o guia é avisado e pode corrigir e republicar.
5. Cada ação de moderação fica registrada (quem, quando, motivo).
6. Página de regras da plataforma.

Marco do Natal: itens 1, 2 e versão mínima do 4. Lançamento: 3, 5, 6.

Fontes principais:

- https://supply.getyourguide.support/hc/en-us/articles/13980977371293-Understanding-the-Activity-Review-Process
- https://supply.getyourguide.support/hc/en-us/articles/14336225334813-Understanding-temporary-suspension-and-permanent-deactivation-of-your-activities-on-GetYourGuide
- https://www.airbnb.com/help/article/1451
- https://developers.mercadolivre.com.br/pt-br/gerenciar-moderacoes
- https://www2.camara.leg.br/legin/fed/lei/2008/lei-11771-17-setembro-2008-580751-normaatualizada-pl.html
- https://noticias.stf.jus.br/postsnoticias/stf-define-parametros-para-responsabilizacao-de-plataformas-por-conteudos-de-terceiros/

## 8. Os bloqueadores, em uma página

Detalhe de cada um no registro da auditoria.

1. Senha do Postgres no histórico do git (commit `2241f18`).
2. Webhook pode descartar a aprovação do pagamento (`webhooks.routes.ts:131-142`): grava o `paymentId` como processado antes de processar.
3. Falha ao consultar o Mercado Pago responde 200 e não há reconciliação antes de expirar a reserva.
4. Não existe reembolso em nenhum caminho.
5. Cancelar reserva pendente não cancela o PIX; pagamento posterior é ignorado.
6. Autoatendimento do turista quebrado: código de 8 caracteres gravado e 6 exigidos; cancelamento por e-mail+código contra token; link de cancelamento para página inexistente; repagamento sem o CPF exigido.
7. Checkout, confirmação e polling chamam rota que exige login de staff (401).
8. Dependências com falhas críticas em runtime (`next` 16.2.1, `next-auth`, `fastify`, `@fastify/jwt`).
9. Build de produção sem lockfile (`--no-frozen-lockfile` nos dois Dockerfiles).
10. `prisma.config.ts` fora da imagem da API (inferência; conferir o log de deploy).

Quebras que só a medição do contrato web↔API achou: lista de guias vazia no painel de disponibilidade (desabilita o select ao criar slot); páginas públicas de guias do tenant e de roteiros do guia sempre vazias; bloco do guia ausente no detalhe da viagem; 400 ao salvar perfil com bio vazia.

## 9. Preferências de trabalho do dono (valem para qualquer sessão)

- Respostas, perguntas e checkpoints sempre em PT-BR; código e caminhos em inglês.
- **Nunca commitar automaticamente.** O dono testa e commita.
- Mobile-first em qualquer alteração de UI (`100dvh`, `clamp()`, iOS Safari).
- Nome na UI é "CAPI"; código interno não muda.
- IDs são CUID, não UUID.
- Manter o design existente: não trocar fontes, ícones, layout nem adicionar seções sem pedir.
