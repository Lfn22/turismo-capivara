import { describe, it, expect, vi, beforeEach } from 'vitest'

const get = vi.fn()

vi.mock('mercadopago', () => ({
  MercadoPagoConfig: vi.fn(function () {}),
  Payment: vi.fn(function () {
    return { get }
  }),
}))

vi.mock('../shared/metrics', () => ({
  paymentsFailedCounter: { add: vi.fn() },
}))

import { getPaymentStatus } from './payment.service'

describe('getPaymentStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('devolve o status do pagamento no MP', async () => {
    process.env.MP_ACCESS_TOKEN = 'test'
    get.mockResolvedValue({ id: 123, status: 'approved' })
    await expect(getPaymentStatus('123')).resolves.toBe('approved')
    expect(get).toHaveBeenCalledWith({ id: '123' })
  })

  it('sem MP_ACCESS_TOKEN devolve null sem chamar o MP', async () => {
    delete process.env.MP_ACCESS_TOKEN
    await expect(getPaymentStatus('123')).resolves.toBeNull()
    expect(get).not.toHaveBeenCalled()
  })

  it('propaga a falha do MP', async () => {
    process.env.MP_ACCESS_TOKEN = 'test'
    get.mockRejectedValue(new Error('timeout'))
    await expect(getPaymentStatus('123')).rejects.toThrow('timeout')
  })
})
