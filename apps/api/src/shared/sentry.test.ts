import { describe, it, expect } from 'vitest'
import { dropClientErrors, scrubRequest } from './sentry'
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

describe('scrubRequest', () => {
  it('remove corpo, query e cookies e corta a query da URL', () => {
    const out = scrubRequest({
      request: {
        url: 'https://api.capi/tenants/x/bookings/b1?email=a@b.com',
        method: 'POST',
        data: { customerCpf: '52998224725', customerEmail: 'a@b.com' },
        query_string: 'email=a@b.com',
        cookies: { sid: '1' },
        headers: { 'user-agent': 'x' },
      },
    } as any)
    expect(out.request).toEqual({
      url: 'https://api.capi/tenants/x/bookings/b1',
      method: 'POST',
      headers: { 'user-agent': 'x' },
    })
  })

  it('limpa a query dos dados de trace e dos spans de uma transação', () => {
    const out = scrubRequest({
      type: 'transaction',
      contexts: {
        trace: { data: { 'http.query': 'email=a@b.com', 'http.target': '/b/1?email=a@b.com' } },
      },
      spans: [
        {
          data: {
            'url.query': 'email=a@b.com',
            'http.url': 'https://x/b/1?email=a@b.com',
            other: 1,
          },
        },
      ],
    } as any)
    expect(JSON.stringify(out)).not.toContain('a@b.com')
    expect(out.contexts!.trace!.data).toEqual({ 'http.target': '/b/1' })
    expect(out.spans![0].data).toEqual({ 'http.url': 'https://x/b/1', other: 1 })
  })

  it('evento sem request passa intacto', () => {
    const event = { event_id: 'e1' } as any
    expect(scrubRequest(event)).toBe(event)
  })
})
