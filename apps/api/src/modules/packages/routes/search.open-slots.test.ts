/**
 * GET /packages/search devolve openSlotsCount: quantos horários o roteiro tem em aberto,
 * no mesmo critério do "Datas abertas" da página do roteiro (status OPEN, sem reserva,
 * a partir de agora). Os cards da home e do /explorar usam para mostrar "Sem vagas".
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import type { Mock } from 'vitest'
import { buildApp } from '../../../__tests__/helpers/build-app'
import { searchPackagesRoute } from './search.route'

vi.mock('../../../database', () => ({
  default: {
    tourPackage: { findMany: vi.fn() },
  },
}))

import prisma from '../../../database'
const db = prisma as unknown as { tourPackage: { findMany: Mock } }

const app = buildApp(searchPackagesRoute)

const PKG = {
  id: 'pkg-1',
  name: 'Trilha',
  price: 330,
  extraGuidePrice: null,
  difficulty: 'EASY',
  duration: 4,
  photos: [],
  createdAt: new Date(),
  meetingPointLat: null,
  meetingPointLng: null,
  tenant: { slug: 'capivara' },
  packageGuides: [],
  conductor: null,
  destination: null,
}

const original = process.env.LANCAMENTO
beforeAll(() => app.ready())
afterAll(() => app.close())
beforeEach(() => {
  vi.clearAllMocks()
  delete process.env.LANCAMENTO
})
afterEach(() => {
  if (original === undefined) delete process.env.LANCAMENTO
  else process.env.LANCAMENTO = original
})

describe('GET /packages/search — openSlotsCount', () => {
  it('conta só horários OPEN, sem reserva e a partir de agora (critério de "Datas abertas")', async () => {
    db.tourPackage.findMany.mockResolvedValue([])
    const antes = Date.now()
    await app.inject({ method: 'GET', url: '/packages/search' })

    const select = db.tourPackage.findMany.mock.calls[0][0].select
    const where = select._count.select.departureSlots.where
    expect(where.status).toBe('OPEN')
    expect(where.booked).toBe(0)
    expect(where.startsAt.gte).toBeInstanceOf(Date)
    const gte = (where.startsAt.gte as Date).getTime()
    expect(gte).toBeGreaterThanOrEqual(antes)
    expect(gte).toBeLessThanOrEqual(Date.now())
  })

  it('devolve a contagem de cada roteiro', async () => {
    db.tourPackage.findMany.mockResolvedValue([
      { ...PKG, id: 'com-data', _count: { departureSlots: 2 } },
      { ...PKG, id: 'sem-data', _count: { departureSlots: 0 } },
    ])
    const res = await app.inject({ method: 'GET', url: '/packages/search' })

    expect(res.statusCode).toBe(200)
    const data = res.json().data as Array<{ id: string; openSlotsCount: number }>
    expect(data.find((p) => p.id === 'com-data')?.openSlotsCount).toBe(2)
    expect(data.find((p) => p.id === 'sem-data')?.openSlotsCount).toBe(0)
  })

  it('antes do lançamento não expõe a contagem (datas ficam ocultas)', async () => {
    process.env.LANCAMENTO = '2999-01-01T00:00:00-03:00'
    db.tourPackage.findMany.mockResolvedValue([{ ...PKG, _count: { departureSlots: 0 } }])
    const res = await app.inject({ method: 'GET', url: '/packages/search' })

    expect(res.statusCode).toBe(200)
    expect(res.body).not.toContain('openSlotsCount')
  })
})
