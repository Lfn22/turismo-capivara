import { describe, it, expect } from 'vitest'
import { dropClientErrors } from './sentry'
import { AppError } from './errors/AppError'

const event = { event_id: 'e1' } as any

describe('dropClientErrors', () => {
  it('descarta AppError 4xx', () => {
    expect(
      dropClientErrors(event, { originalException: new AppError('SLOT_NOT_FOUND', 404) }),
    ).toBeNull()
  })
  it('descarta o objeto 429 do rate limit', () => {
    expect(
      dropClientErrors(event, { originalException: { statusCode: 429, message: 'x' } }),
    ).toBeNull()
  })
  it('mantém AppError 5xx', () => {
    expect(
      dropClientErrors(event, {
        originalException: new AppError('Serviço de pagamento indisponível', 502),
      }),
    ).toBe(event)
  })
  it('mantém erro sem statusCode', () => {
    expect(dropClientErrors(event, { originalException: new Error('boom') })).toBe(event)
  })
  it('mantém evento sem exceção original (captureMessage)', () => {
    expect(dropClientErrors(event, {})).toBe(event)
  })
})
