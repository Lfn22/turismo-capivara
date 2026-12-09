import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'

vi.mock('../../database', () => ({
  default: {
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  },
}))
vi.mock('./anonymize-user', () => ({ anonymizeUser: vi.fn().mockResolvedValue(undefined) }))

import { buildApp } from '../../__tests__/helpers/build-app'
import prisma from '../../database'
import { anonymizeUser } from './anonymize-user'
import { platformTouristsRoutes } from './platform-tourists.routes'

const db = prisma as any
const app = buildApp(platformTouristsRoutes)
beforeAll(() => app.ready())
afterAll(() => app.close())

const auth = (role: string, sub = 'staff1') => ({
  authorization: `Bearer ${app.jwt.sign({ sub, tenantId: 't1', role, name: 'X', approvalStatus: 'APPROVED' })}`,
})

beforeEach(() => {
  vi.clearAllMocks()
  // authenticate revalida o papel da equipe no banco
  db.user.findUnique.mockImplementation(async ({ where }: any) =>
    where.id === 'staff1'
      ? { role: 'PLATFORM_ADMIN', name: 'Staff' }
      : where.id === 'u1'
        ? { id: 'u1', email: 'joao@x.com', role: 'CLIENTE' }
        : where.id === 'g1'
          ? { id: 'g1', email: 'g@x.com', role: 'CONDUTOR' }
          : null,
  )
  db.user.findMany.mockResolvedValue([
    { id: 'u1', name: 'João', email: 'joao@x.com', createdAt: new Date('2026-12-01') },
  ])
})

describe('GET /platform/tourists', () => {
  it('ADMIN de operadora -> 403', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/platform/tourists',
      headers: auth('ADMIN'),
    })
    expect(res.statusCode).toBe(403)
  })

  it('busca por nome/e-mail, só CLIENTE e sem os já excluídos', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/platform/tourists?q=joao',
      headers: auth('PLATFORM_ADMIN'),
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().tourists).toEqual([
      { id: 'u1', name: 'João', email: 'joao@x.com', createdAt: '2026-12-01T00:00:00.000Z' },
    ])
    const where = db.user.findMany.mock.calls[0][0].where
    expect(where).toMatchObject({
      role: 'CLIENTE',
      NOT: { email: { endsWith: '@anonimo.invalid' } },
      OR: [
        { name: { contains: 'joao', mode: 'insensitive' } },
        { email: { contains: 'joao', mode: 'insensitive' } },
      ],
    })
  })
})

describe('DELETE /platform/tourists/:userId', () => {
  it('ADMIN de operadora -> 403 sem anonimizar', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: '/platform/tourists/u1',
      headers: auth('ADMIN'),
    })
    expect(res.statusCode).toBe(403)
    expect(anonymizeUser).not.toHaveBeenCalled()
  })

  it('anonimiza o turista e responde 200', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: '/platform/tourists/u1',
      headers: auth('PLATFORM_ADMIN'),
    })
    expect(res.statusCode).toBe(200)
    expect(anonymizeUser).toHaveBeenCalledWith('u1')
  })

  it('conta que não é de turista (guia) -> 404', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: '/platform/tourists/g1',
      headers: auth('PLATFORM_ADMIN'),
    })
    expect(res.statusCode).toBe(404)
    expect(anonymizeUser).not.toHaveBeenCalled()
  })

  it('inexistente -> 404', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: '/platform/tourists/zz',
      headers: auth('PLATFORM_ADMIN'),
    })
    expect(res.statusCode).toBe(404)
  })
})
