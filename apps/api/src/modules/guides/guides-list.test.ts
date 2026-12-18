/**
 * GET /guides — lista pública de guias aprovados, com a contagem de roteiros
 * (mesmo critério de GET /guides/:id/packages: participação aceita em roteiro publicado).
 */
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'

vi.mock('../../database', () => ({
  default: {
    guideProfile: { findMany: vi.fn() },
  },
}))

vi.mock('../../shared/email', () => ({
  getResend: vi.fn(() => null),
  getEmailFrom: vi.fn(() => 'test@example.com'),
}))

import { buildApp } from '../../__tests__/helpers/build-app'
import { guidesRoutes } from './guides.routes'
import prisma from '../../database'

const db = prisma as any
const app = buildApp(guidesRoutes)

beforeAll(() => app.ready())
afterAll(() => app.close())

describe('GET /guides', () => {
  it('devolve a contagem de roteiros de cada guia', async () => {
    db.guideProfile.findMany.mockResolvedValue([
      {
        id: 'gp1',
        photoUrl: null,
        especialidades: ['Trilhas'],
        user: { id: 'u1', name: 'Ana Guia' },
        _count: { packageGuides: 3 },
      },
    ])

    const res = await app.inject({ method: 'GET', url: '/guides' })

    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual([
      { id: 'gp1', name: 'Ana Guia', photoUrl: null, specialties: ['Trilhas'], packageCount: 3 },
    ])
  })

  it('conta só participações aceitas em roteiro ativo e publicado', async () => {
    db.guideProfile.findMany.mockResolvedValue([])

    await app.inject({ method: 'GET', url: '/guides' })

    const { select } = db.guideProfile.findMany.mock.calls.at(-1)[0]
    const where = select._count.select.packageGuides.where
    expect(where.status).toBe('ACCEPTED')
    expect(where.package).toMatchObject({ active: true, publishedAt: { not: null } })
  })
})
