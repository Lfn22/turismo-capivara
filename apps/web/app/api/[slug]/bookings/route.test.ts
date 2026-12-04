import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('next-auth/jwt', () => ({ getToken: vi.fn(async () => null) }))

import { POST } from './route'

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockResolvedValue(new Response('{}', { status: 201 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

function call(headers: Record<string, string>) {
  const req = new NextRequest('http://localhost/api/capi/bookings', {
    method: 'POST',
    body: '{}',
    headers: { 'Content-Type': 'application/json', ...headers },
  })
  return POST(req, { params: Promise.resolve({ slug: 'capi' }) })
}

describe('POST /api/[slug]/bookings — Idempotency-Key', () => {
  it('repassa Idempotency-Key para a API', async () => {
    await call({ 'Idempotency-Key': 'abc-123' })
    expect(fetchMock.mock.calls[0][1].headers['Idempotency-Key']).toBe('abc-123')
  })

  it('sem o header, não envia Idempotency-Key', async () => {
    await call({})
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key')
  })

  it('ignora chave com mais de 100 caracteres', async () => {
    await call({ 'Idempotency-Key': 'x'.repeat(101) })
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key')
  })
})
