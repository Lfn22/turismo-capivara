import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import Fastify, { FastifyInstance } from 'fastify'
import rateLimit from '@fastify/rate-limit'

vi.mock('../shared/sentry', () => ({
  initSentry: vi.fn(),
  Sentry: {
    captureException: vi.fn(),
    withScope: vi.fn((cb: (scope: unknown) => void) => cb({ setTag: vi.fn(), setUser: vi.fn() })),
  },
}))

import { Sentry } from '../shared/sentry'
import { errorHandler } from '../shared/errors/error-handler'
import { globalRateLimit } from '../shared/utils/global-rate-limit'
import { AppError } from '../shared/errors/AppError'

let app: FastifyInstance

beforeEach(async () => {
  vi.clearAllMocks()
  app = Fastify({ logger: false })
  await app.register(rateLimit, globalRateLimit)
  app.setErrorHandler(errorHandler)
  app.post('/eco', async (req) => req.body)
  app.get('/ok', async () => ({ ok: true }))
  app.get('/negocio', async () => {
    throw new AppError('SLOT_NOT_FOUND', 404)
  })
  app.get('/pagamento', async () => {
    throw new AppError('Serviço de pagamento indisponível', 502)
  })
  app.get('/boom', async () => {
    throw new Error('segredo interno')
  })
  await app.ready()
})

afterEach(async () => {
  await app.close()
})

describe('errorHandler', () => {
  it('JSON malformado responde 400 em português e não vai ao Sentry', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/eco',
      headers: { 'content-type': 'application/json' },
      payload: '{"a":',
    })
    expect(res.statusCode).toBe(400)
    expect(res.json()).toEqual({ message: 'Requisição inválida' })
    expect(Sentry.captureException).not.toHaveBeenCalled()
  })

  it('estouro do rate limit global responde 429 com retry-after e não vai ao Sentry', async () => {
    for (let i = 0; i < 100; i++) await app.inject({ method: 'GET', url: '/ok' })
    const res = await app.inject({ method: 'GET', url: '/ok' })
    expect(res.statusCode).toBe(429)
    expect(res.json().message).toMatch(/^Muitas requisições/)
    expect(res.headers['retry-after']).toBeDefined()
    expect(Sentry.captureException).not.toHaveBeenCalled()
  })

  it('AppError 4xx mantém status e mensagem, sem Sentry', async () => {
    const res = await app.inject({ method: 'GET', url: '/negocio' })
    expect(res.statusCode).toBe(404)
    expect(res.json()).toEqual({ message: 'SLOT_NOT_FOUND' })
    expect(Sentry.captureException).not.toHaveBeenCalled()
  })

  it('AppError 5xx mantém status e mensagem e vai ao Sentry', async () => {
    const res = await app.inject({ method: 'GET', url: '/pagamento' })
    expect(res.statusCode).toBe(502)
    expect(res.json()).toEqual({ message: 'Serviço de pagamento indisponível' })
    expect(Sentry.captureException).toHaveBeenCalledTimes(1)
  })

  it('erro inesperado responde 500 genérico, sem vazar a mensagem, e vai ao Sentry', async () => {
    const res = await app.inject({ method: 'GET', url: '/boom' })
    expect(res.statusCode).toBe(500)
    expect(res.json()).toEqual({ message: 'Erro interno do servidor' })
    expect(Sentry.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'segredo interno' }),
    )
  })
})
