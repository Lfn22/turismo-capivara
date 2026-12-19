/**
 * Antes de LANCAMENTO nenhuma rota pública expõe price/priceFrom/extraGuidePrice/departureSlots.
 * Depois da data (ou sem a variável) o comportamento é o de sempre.
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import type { Mock } from 'vitest'
import { buildApp } from './helpers/build-app'
import { publicPackagesRoute } from '../modules/packages/routes/public.route'
import { slotsRoute } from '../modules/packages/routes/slots.route'
import { searchPackagesRoute } from '../modules/packages/routes/search.route'
import { publicDestinationsRoute } from '../modules/destinations/routes/public.route'
import { guidesRoutes } from '../modules/guides/guides.routes'

vi.mock('../shared/email', () => ({ getResend: vi.fn(() => null) }))
vi.mock('../database', () => ({
  default: {
    tenant: { findUnique: vi.fn() },
    tourPackage: { findMany: vi.fn(), findFirst: vi.fn() },
    departureSlot: { findMany: vi.fn() },
    destination: { findUnique: vi.fn() },
    guideProfile: { findFirst: vi.fn() },
    packageGuide: { findMany: vi.fn() },
    $queryRaw: vi.fn(),
  },
}))

import prisma from '../database'

const db = prisma as unknown as {
  tenant: { findUnique: Mock }
  tourPackage: { findMany: Mock; findFirst: Mock }
  departureSlot: { findMany: Mock }
  destination: { findUnique: Mock }
  guideProfile: { findFirst: Mock }
  packageGuide: { findMany: Mock }
}

const app = buildApp(
  publicPackagesRoute,
  slotsRoute,
  searchPackagesRoute,
  publicDestinationsRoute,
  guidesRoutes,
)

const FUTURO = '2999-01-01T00:00:00-03:00'
const PASSADO = '2000-01-01T00:00:00-03:00'
const PROIBIDOS = ['"price"', '"priceFrom"', '"extraGuidePrice"', '"departureSlots"']

const SLOT = {
  id: 'slot-1',
  startsAt: new Date('2999-06-01T10:00:00Z'),
  capacity: 8,
  booked: 0,
  status: 'OPEN',
  minCapacity: 1,
  maxGuides: 2,
}
const PKG = {
  id: 'ckpkg0000000000000000001',
  name: 'Trilha',
  description: 'Desc',
  duration: 4,
  durationMaxHours: null,
  bufferMinutes: 0,
  price: 150,
  extraGuidePrice: 100,
  difficulty: 'EASY',
  active: true,
  photos: [],
  highlights: [],
  departureSlots: [SLOT],
  tenant: { slug: 'capivara' },
  packageGuides: [],
  conductor: null,
  destination: null,
  createdAt: new Date(),
  meetingPointLat: null,
  meetingPointLng: null,
  durationMinHours: 2,
}
const TENANT = { id: 'tenant-1', slug: 'capivara' }

const original = process.env.LANCAMENTO
beforeAll(() => app.ready())
afterAll(() => app.close())
beforeEach(() => {
  vi.resetAllMocks()
  db.tenant.findUnique.mockResolvedValue(TENANT)
  db.tourPackage.findMany.mockResolvedValue([PKG])
  db.tourPackage.findFirst.mockResolvedValue(PKG)
  db.departureSlot.findMany.mockResolvedValue([SLOT])
  db.destination.findUnique.mockResolvedValue({ id: 'dest-1', lat: 1, lng: 2 })
  db.guideProfile.findFirst.mockResolvedValue({
    id: 'g1',
    photoUrl: null,
    bio: null,
    especialidades: [],
    regioes: [],
    portfolioPhotos: [],
    user: { name: 'Guia', tenant: { slug: 'capivara' }, tourPackages: [PKG] },
  })
  db.packageGuide.findMany.mockResolvedValue([{ package: PKG }])
})
afterEach(() => {
  if (original === undefined) delete process.env.LANCAMENTO
  else process.env.LANCAMENTO = original
})

const ROTAS = [
  '/tenants/capivara/packages',
  '/tenants/capivara/packages/ckpkg0000000000000000001',
  '/tenants/capivara/packages/ckpkg0000000000000000001/slots',
  '/packages/search',
  '/destinations/foz/guides/g1',
  '/destinations/foz/packages',
  '/guides/g1/packages',
]

describe('antes do lançamento', () => {
  beforeEach(() => {
    process.env.LANCAMENTO = FUTURO
  })

  it.each(ROTAS)('%s não expõe preço nem datas', async (url) => {
    const res = await app.inject({ method: 'GET', url })
    expect(res.statusCode).toBe(200)
    for (const campo of PROIBIDOS) expect(res.body).not.toContain(campo)
  })

  it('lista de roteiros ignora filtros de preço e data', async () => {
    const url =
      '/tenants/capivara/packages?minPrice=999999&maxPrice=1&dateFrom=2999-01-01T00:00:00.000Z&dateTo=2999-02-01T00:00:00.000Z&sortBy=price_asc'
    await app.inject({ method: 'GET', url })
    const args = db.tourPackage.findMany.mock.calls[0][0]
    expect(args.where).not.toHaveProperty('price')
    expect(args.where).not.toHaveProperty('departureSlots')
    expect(args.orderBy).toEqual({ createdAt: 'desc' })
  })

  it('lista de roteiros ignora minAvailable', async () => {
    await app.inject({ method: 'GET', url: '/tenants/capivara/packages?minAvailable=2' })
    expect((prisma as unknown as { $queryRaw: Mock }).$queryRaw).not.toHaveBeenCalled()
    expect(db.tourPackage.findMany.mock.calls[0][0].where).not.toHaveProperty('id')
  })

  it('busca ignora min_price/max_price e ordenação por preço', async () => {
    await app.inject({ method: 'GET', url: '/packages/search?min_price=999999&sort=price_desc' })
    const args = db.tourPackage.findMany.mock.calls[0][0]
    expect(JSON.stringify(args.where)).not.toContain('price')
    expect(args.orderBy).toEqual({ createdAt: 'desc' })
  })

  it('slots públicos respondem []', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/capivara/packages/ckpkg0000000000000000001/slots',
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual([])
  })
})

describe('depois do lançamento', () => {
  beforeEach(() => {
    process.env.LANCAMENTO = PASSADO
  })

  it('lista de roteiros mantém price e departureSlots', async () => {
    const res = await app.inject({ method: 'GET', url: '/tenants/capivara/packages' })
    expect(res.body).toContain('"price":150')
    expect(res.body).toContain('"departureSlots"')
  })

  it('detalhe do roteiro mantém price', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/capivara/packages/ckpkg0000000000000000001',
    })
    expect(res.body).toContain('"price":150')
  })

  it('slots públicos listam os horários', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/capivara/packages/ckpkg0000000000000000001/slots',
    })
    expect(res.json()).toHaveLength(1)
  })

  it('busca mantém priceFrom e filtro de preço', async () => {
    db.tourPackage.findMany.mockResolvedValue([{ ...PKG, _count: { departureSlots: 1 } }])
    const res = await app.inject({ method: 'GET', url: '/packages/search?min_price=10' })
    expect(res.body).toContain('"priceFrom":150')
    expect(db.tourPackage.findMany.mock.calls[0][0].where.AND[0].price).toEqual({ gte: 10 })
  })

  it('guia por destino mantém price e departureSlots', async () => {
    const res = await app.inject({ method: 'GET', url: '/destinations/foz/guides/g1' })
    expect(res.body).toContain('"price":150')
    expect(res.body).toContain('"departureSlots"')
  })

  it('pacotes do destino mantêm price', async () => {
    const res = await app.inject({ method: 'GET', url: '/destinations/foz/packages' })
    expect(res.body).toContain('"price":150')
  })

  it('pacotes do guia mantêm price', async () => {
    const res = await app.inject({ method: 'GET', url: '/guides/g1/packages' })
    expect(res.body).toContain('"price":150')
  })
})
