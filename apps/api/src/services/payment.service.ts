import { MercadoPagoConfig, Payment } from 'mercadopago'
import pino from 'pino'
import { AppError } from '../shared/errors/AppError'
import { paymentsFailedCounter } from '../shared/metrics'
import { Sentry } from '../shared/sentry'
import { buildStaticPix } from '../shared/pix-static'

const logger = pino({ name: 'payment-service' })

export interface PixPaymentResult {
  /** null no PIX fixo: não há cobrança no Mercado Pago */
  paymentId: string | null
  paymentUrl: string | null
  qrCode: string
  expiresAt: Date
}

interface CreatePixPaymentInput {
  bookingId: string
  transactionAmount: number
  description: string
  customerEmail: string
  customerCpf: string
  /**
   * Validade do PIX em minutos, contada a partir do momento em que a cobrança é criada
   * (o MP exige no mínimo 30 min). O vencimento é calculado uma vez em createPixPayment
   * e devolvido em result.expiresAt.
   */
  expiresInMinutes: number
  /**
   * Chave de idempotência no MP. Padrão: bookingId (protege as retentativas da criação).
   * O repay precisa de uma chave própria — reusar o bookingId devolveria a cobrança antiga.
   */
  idempotencyKey?: string
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function attemptCreatePayment(
  input: CreatePixPaymentInput,
  expiresAt: Date,
): Promise<PixPaymentResult> {
  const token = process.env.MP_ACCESS_TOKEN

  // 1. Bypass para ambiente de desenvolvimento (Mock)
  if (!token) {
    if (process.env.NODE_ENV === 'production') {
      throw new AppError('Serviço de pagamento temporariamente indisponível', 503)
    }
    logger.warn('MP_ACCESS_TOKEN ausente — retornando pagamento Pix simulado (MOCK)')
    return {
      paymentId: `mock_${Date.now()}`,
      paymentUrl: 'https://mercadopago.com.br/mock-checkout',
      qrCode: '00020126580014br.gov.bcb.pix0136mock-pix-code-para-testes-locais',
      expiresAt,
    }
  }

  // 2. Execução Real com a API do Mercado Pago
  const client = new MercadoPagoConfig({ accessToken: token, options: { timeout: 8000 } })
  const response = await new Payment(client).create({
    body: {
      transaction_amount: input.transactionAmount,
      description: input.description,
      payment_method_id: 'pix',
      date_of_expiration: expiresAt.toISOString(),
      payer: {
        email: input.customerEmail,
        identification: {
          type: 'CPF',
          number: input.customerCpf.replace(/\D/g, ''),
        },
      },
      external_reference: input.bookingId,
    },
    // C-1: chave estável por reserva — as 3 tentativas de createPixPayment enviam
    // a mesma chave, então um timeout local em uma tentativa que o MP já processou
    // retorna o pagamento existente em vez de criar uma segunda cobrança PIX.
    requestOptions: { idempotencyKey: input.idempotencyKey ?? input.bookingId },
  })

  const ticketUrl = response.point_of_interaction?.transaction_data?.ticket_url
  const qrCode = response.point_of_interaction?.transaction_data?.qr_code

  if (!ticketUrl || !qrCode || !response.id) {
    throw new Error('Resposta do Mercado Pago incompleta')
  }

  return {
    paymentId: String(response.id),
    paymentUrl: ticketUrl,
    qrCode,
    expiresAt,
  }
}

export async function createPixPayment(input: CreatePixPaymentInput): Promise<PixPaymentResult> {
  const maxAttempts = 3
  let lastError: unknown
  // Calculado uma vez: todas as tentativas enviam o mesmo vencimento ao MP
  const expiresAt = new Date(Date.now() + input.expiresInMinutes * 60_000)

  // PIX fixo (sem CNPJ): código estático na chave da plataforma; o super-admin confirma
  // conferindo o extrato. As três variáveis são exigidas na inicialização (shared/env.ts).
  if (process.env.PAYMENT_MODE === 'pix_fixo') {
    return {
      paymentId: null,
      paymentUrl: null,
      qrCode: buildStaticPix({
        key: process.env.PIX_KEY ?? '',
        name: process.env.PIX_MERCHANT_NAME ?? '',
        city: process.env.PIX_MERCHANT_CITY ?? '',
        amount: input.transactionAmount,
        // Mesmo código de 6 caracteres que o turista e o super-admin veem: acha o PIX no extrato
        txid: input.bookingId.slice(-6).toUpperCase(),
      }),
      expiresAt,
    }
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await attemptCreatePayment(input, expiresAt)
    } catch (err) {
      lastError = err
      if (attempt < maxAttempts) {
        const delayMs = Math.pow(2, attempt - 1) * 500 // 500ms, 1000ms
        await sleep(delayMs)
      }
    }
  }

  logger.error({ err: lastError }, 'createPixPayment falhou após 3 tentativas')
  // Mesmo objeto reportado e lançado: a captura do error handler vira no-op e sobra um evento só
  const error = new AppError('Serviço de pagamento indisponível', 502)
  error.cause = lastError
  Sentry.captureException(error, {
    tags: { flow: 'create_pix' },
    extra: { bookingId: input.bookingId },
  })
  paymentsFailedCounter.add(1, { reason: 'create_pix_failed' })
  throw error
}

// CR-003: Cancel an MP payment to avoid orphaned charges on DB rollback
export async function cancelPixPayment(paymentId: string): Promise<void> {
  const token = process.env.MP_ACCESS_TOKEN
  if (!token) return // dev mock — nothing to cancel
  const response = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'cancelled' }),
  })
  if (!response.ok) {
    const body = await response.text().catch(() => '')
    paymentsFailedCounter.add(1, { reason: 'cancel_pix_failed' })
    throw new Error(`cancelPixPayment falhou (HTTP ${response.status}): ${body}`)
  }
}

// Status atual do pagamento no MP ('approved', 'pending', 'cancelled'...). Sem token: null.
export async function getPaymentStatus(paymentId: string): Promise<string | null> {
  const token = process.env.MP_ACCESS_TOKEN
  if (!token) return null
  const client = new MercadoPagoConfig({ accessToken: token, options: { timeout: 8000 } })
  const response = await new Payment(client).get({ id: paymentId })
  return response.status ?? null
}

// Estorno total de um pagamento aprovado (cancelamento de reserva paga, pagamento tardio
// sem vaga, pagamento em dobro). A chave de idempotência por pagamento garante que
// retries do webhook/cancelamento nunca gerem dois estornos.
// `amount` (reais) faz estorno parcial — cancelamento do turista com multa; sem ele, total.
export async function refundPayment(paymentId: string, amount?: number): Promise<void> {
  const token = process.env.MP_ACCESS_TOKEN
  if (!token) return // dev mock — nada a estornar
  if (amount !== undefined) {
    // Estorno parcial anterior pode ter sido concluído no MP sem a resposta chegar aqui
    // (a reserva seguiu ativa). O percentual só cai com o tempo, então o que já voltou
    // cobre o devido agora: não estorna de novo.
    const current = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!current.ok) {
      paymentsFailedCounter.add(1, { reason: 'refund_failed' })
      throw new Error(`refundPayment: consulta do pagamento falhou (HTTP ${current.status})`)
    }
    const payment = (await current.json()) as { transaction_amount_refunded?: number }
    if ((payment.transaction_amount_refunded ?? 0) > 0) return
  }
  const response = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}/refunds`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      // Parcial leva o valor (centavos) na chave: nunca colide com o estorno total
      'X-Idempotency-Key':
        amount === undefined
          ? `refund-${paymentId}`
          : `refund-${paymentId}-${Math.round(amount * 100)}`,
    },
    body: JSON.stringify(amount === undefined ? {} : { amount }),
  })
  if (!response.ok) {
    const body = await response.text().catch(() => '')
    paymentsFailedCounter.add(1, { reason: 'refund_failed' })
    throw new Error(`refundPayment falhou (HTTP ${response.status}): ${body}`)
  }
}
