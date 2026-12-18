import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const create = vi.fn()

vi.mock('mercadopago', () => ({
  MercadoPagoConfig: vi.fn(function () {}),
  Payment: vi.fn(function () {
    return { create }
  }),
}))

vi.mock('../shared/metrics', () => ({
  paymentsFailedCounter: { add: vi.fn() },
}))

vi.mock('../shared/sentry', () => ({ Sentry: { captureException: vi.fn() } }))

import { createPixPayment } from './payment.service'
import { Sentry } from '../shared/sentry'
import { paymentsFailedCounter } from '../shared/metrics'
import { buildStaticPix } from '../shared/pix-static'

const base = {
  bookingId: 'b1',
  transactionAmount: 300,
  description: 'x',
  customerEmail: 'a@b.com',
  customerCpf: '52998224725',
}

function mpResponse() {
  return {
    id: 123,
    point_of_interaction: {
      transaction_data: { ticket_url: 'https://mp/ticket', qr_code: 'qr' },
    },
  }
}

describe('createPixPayment — vencimento', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    process.env.MP_ACCESS_TOKEN = 'test'
  })

  afterEach(() => {
    vi.useRealTimers()
    delete process.env.MP_ACCESS_TOKEN
  })

  it('envia ao MP um vencimento de expiresInMinutes a partir do momento da chamada', async () => {
    vi.setSystemTime(new Date('2027-01-01T12:00:00.000Z'))
    create.mockResolvedValue(mpResponse())

    const r = await createPixPayment({ ...base, expiresInMinutes: 30 })

    expect(create.mock.calls[0][0].body.date_of_expiration).toBe('2027-01-01T12:30:00.000Z')
    expect(r.expiresAt.toISOString()).toBe('2027-01-01T12:30:00.000Z')
  })

  it('as retentativas enviam o mesmo vencimento da primeira', async () => {
    vi.setSystemTime(new Date('2027-01-01T12:00:00.000Z'))
    create.mockRejectedValueOnce(new Error('timeout')).mockResolvedValue(mpResponse())

    const p = createPixPayment({ ...base, expiresInMinutes: 30 })
    await vi.advanceTimersByTimeAsync(600)
    const r = await p

    expect(create).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[1][0].body.date_of_expiration).toBe(
      create.mock.calls[0][0].body.date_of_expiration,
    )
    expect(r.expiresAt.toISOString()).toBe('2027-01-01T12:30:00.000Z')
  })

  it('sem MP_ACCESS_TOKEN (mock de dev) devolve o mesmo vencimento calculado', async () => {
    delete process.env.MP_ACCESS_TOKEN
    vi.setSystemTime(new Date('2027-01-01T12:00:00.000Z'))

    const r = await createPixPayment({ ...base, expiresInMinutes: 30 })

    expect(create).not.toHaveBeenCalled()
    expect(r.expiresAt.toISOString()).toBe('2027-01-01T12:30:00.000Z')
  })
})

describe('createPixPayment — falha definitiva', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    process.env.MP_ACCESS_TOKEN = 'test'
  })

  afterEach(() => {
    vi.useRealTimers()
    delete process.env.MP_ACCESS_TOKEN
  })

  it('reporta ao Sentry com a reserva, conta a falha e lança o mesmo erro reportado', async () => {
    const mpError = new Error('MP fora do ar')
    create.mockRejectedValue(mpError)

    const promise = createPixPayment({ ...base, expiresInMinutes: 30 }).catch((e) => e)
    await vi.runAllTimersAsync()
    const thrown = await promise

    expect(create).toHaveBeenCalledTimes(3)
    expect(thrown).toMatchObject({ statusCode: 502, message: 'Serviço de pagamento indisponível' })
    expect(thrown.cause).toBe(mpError)
    expect(Sentry.captureException).toHaveBeenCalledTimes(1)
    expect(Sentry.captureException).toHaveBeenCalledWith(thrown, {
      tags: { flow: 'create_pix' },
      extra: { bookingId: 'b1' },
    })
    expect(paymentsFailedCounter.add).toHaveBeenCalledWith(1, { reason: 'create_pix_failed' })
  })

  it('sucesso na segunda tentativa não reporta nada', async () => {
    create.mockRejectedValueOnce(new Error('instável')).mockResolvedValueOnce(mpResponse())
    const promise = createPixPayment({ ...base, expiresInMinutes: 30 })
    await vi.runAllTimersAsync()
    await expect(promise).resolves.toMatchObject({ paymentId: '123' })
    expect(Sentry.captureException).not.toHaveBeenCalled()
    expect(paymentsFailedCounter.add).not.toHaveBeenCalled()
  })
})

describe('createPixPayment — PAYMENT_MODE=pix_fixo', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.MP_ACCESS_TOKEN = 'test'
    process.env.PAYMENT_MODE = 'pix_fixo'
    process.env.PIX_KEY = 'chave@exemplo.com'
    process.env.PIX_MERCHANT_NAME = 'Fulano de Tal'
    process.env.PIX_MERCHANT_CITY = 'Teresina'
  })

  afterEach(() => {
    for (const k of [
      'MP_ACCESS_TOKEN',
      'PAYMENT_MODE',
      'PIX_KEY',
      'PIX_MERCHANT_NAME',
      'PIX_MERCHANT_CITY',
    ])
      delete process.env[k]
  })

  it('não chama o Mercado Pago e devolve o BR Code estático com o valor e o código da reserva', async () => {
    const r = await createPixPayment({
      ...base,
      bookingId: 'cmxyz0000abc123',
      transactionAmount: 300,
      expiresInMinutes: 720,
    })

    expect(create).not.toHaveBeenCalled()
    expect(r.paymentId).toBeNull()
    expect(r.paymentUrl).toBeNull()
    expect(r.qrCode).toBe(
      buildStaticPix({
        key: 'chave@exemplo.com',
        name: 'Fulano de Tal',
        city: 'Teresina',
        amount: 300,
        txid: 'ABC123',
      }),
    )
    expect(r.qrCode).toContain('5406300.00')
    // txid = código de 6 caracteres que o turista e o super-admin veem (id.slice(-6) em maiúsculas)
    expect(r.qrCode).toContain('62100506ABC123')
  })
})
