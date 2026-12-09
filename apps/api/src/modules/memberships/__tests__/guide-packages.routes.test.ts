import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import type { Mock } from 'vitest'
import { buildApp } from '../../../__tests__/helpers/build-app'

vi.mock('../../../database', () => ({
  default: {
    user: { findUnique: vi.fn() },
    guideProfile: { findUnique: vi.fn() },
    tourPackage: { findMany: vi.fn(), count: vi.fn() },
    packageGuide: { findMany: vi.fn() },
    destination: { findMany: vi.fn() },
  },
}))

import prisma from '../../../database'
import { guidePackagesRoutes } from '../guide-packages.routes'
import { guidesRoutes } from '../../guides/guides.routes'

const db = prisma as unknown as Record<string, Record<string, Mock>>

const app = buildApp(async (instance) => {
  await instance.register(guidesRoutes)
  await instance.register(guidePackagesRoutes)
})
beforeAll(() => app.ready())
afterAll(() => app.close())

const auth = (role = 'CONDUTOR') => ({
  authorization: `Bearer ${app.jwt.sign({ sub: 'u1', tenantId: 't1', role, name: 'X', approvalStatus: 'APPROVED' })}`,
})

function pkgRow(over: Record<string, unknown> = {}) {
  return {
    id: 'p1',
    name: 'Trilha',
    photos: ['https://img/1.jpg', 'https://img/2.jpg'],
    active: true,
    publishedAt: new Date('2026-01-01'),
    price: '600.00',
    extraGuidePrice: '150.00',
    tenant: {
      slug: 'agencia-y',
      name: 'Agência Y',
      destination: { slug: 'serra', title: 'Serra' },
    },
    destination: null,
    ...over,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  db.guideProfile.findUnique.mockResolvedValue({ id: 'gp1' })
  db.user.findUnique.mockResolvedValue({ approvalStatus: 'APPROVED' })
  db.tourPackage.findMany.mockResolvedValue([])
  db.tourPackage.count.mockResolvedValue(0)
  db.packageGuide.findMany.mockResolvedValue([])
  db.destination.findMany.mockResolvedValue([])
})

describe('GET /guides/me/packages', () => {
  it('sem token → 401; CLIENTE e ADMIN → 403', async () => {
    expect((await app.inject({ method: 'GET', url: '/guides/me/packages' })).statusCode).toBe(401)
    for (const role of ['CLIENTE', 'ADMIN']) {
      const res = await app.inject({
        method: 'GET',
        url: '/guides/me/packages',
        headers: auth(role),
      })
      expect(res.statusCode).toBe(403)
    }
  })

  it('separa os roteiros próprios dos em que participa, com a agência de cada um', async () => {
    db.tourPackage.findMany.mockResolvedValue([
      pkgRow({
        id: 'own-1',
        name: 'Meu',
        publishedAt: null,
        tenant: { slug: 'eu', name: 'Eu', destination: null },
      }),
    ])
    db.packageGuide.findMany.mockResolvedValue([{ package: pkgRow({ id: 'p-y' }) }])

    const res = await app.inject({ method: 'GET', url: '/guides/me/packages', headers: auth() })

    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({
      own: [
        {
          id: 'own-1',
          name: 'Meu',
          photo: 'https://img/1.jpg',
          status: 'DRAFT',
          tenantSlug: 'eu',
          tenantName: 'Eu',
          destinationTitle: null,
        },
      ],
      participating: [
        {
          id: 'p-y',
          name: 'Trilha',
          photo: 'https://img/1.jpg',
          status: 'PUBLISHED',
          tenantSlug: 'agencia-y',
          tenantName: 'Agência Y',
          destinationTitle: 'Serra',
        },
      ],
    })
  })

  it('próprios: do guia e sem os ocultos; participando: só aceitos, de outro dono, roteiro no ar', async () => {
    await app.inject({ method: 'GET', url: '/guides/me/packages', headers: auth() })

    expect(db.tourPackage.findMany.mock.calls[0][0].where).toEqual({
      conductorId: 'u1',
      active: true,
    })
    const where = db.packageGuide.findMany.mock.calls[0][0].where
    expect(where.guideId).toBe('gp1')
    expect(where.status).toBe('ACCEPTED')
    const pkgWhere = JSON.stringify(where.package)
    expect(pkgWhere).toContain('"active":true')
    expect(pkgWhere).toContain('"publishedAt":{"not":null}')
    expect(pkgWhere).toContain('"approvalStatus":"APPROVED"')
    expect(pkgWhere).toContain('"destination":{"active":true}')
    expect(pkgWhere).toContain('"conductorId":{"not":"u1"}')
  })
})

describe('GET /guides/me/package-catalog', () => {
  it('só CONDUTOR', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/guides/me/package-catalog',
      headers: auth('CLIENTE'),
    })
    expect(res.statusCode).toBe(403)
  })

  it('pagina com 12 por padrão e limita a 24', async () => {
    await app.inject({ method: 'GET', url: '/guides/me/package-catalog', headers: auth() })
    expect(db.tourPackage.findMany.mock.calls[0][0]).toMatchObject({ skip: 0, take: 12 })

    const res = await app.inject({
      method: 'GET',
      url: '/guides/me/package-catalog?pageSize=100',
      headers: auth(),
    })
    expect(res.statusCode).toBe(400)

    await app.inject({
      method: 'GET',
      url: '/guides/me/package-catalog?page=3&pageSize=24',
      headers: auth(),
    })
    expect(db.tourPackage.findMany.mock.calls[1][0]).toMatchObject({ skip: 48, take: 24 })
  })

  it('só publicados, ativos, de agência aprovada, destino no ar e de outro dono; busca e destino filtram', async () => {
    await app.inject({
      method: 'GET',
      url: '/guides/me/package-catalog?q=trilha&destination=serra',
      headers: auth(),
    })
    const where = db.tourPackage.findMany.mock.calls[0][0].where
    const json = JSON.stringify(where)
    expect(json).toContain('"active":true')
    expect(json).toContain('"publishedAt":{"not":null}')
    expect(json).toContain('"approvalStatus":"APPROVED"')
    expect(json).toContain('"conductorId":{"not":"u1"}')
    expect(json).toContain('"name":{"contains":"trilha","mode":"insensitive"}')
    expect(json).toContain('"slug":"serra"')
    expect(db.tourPackage.count.mock.calls[0][0].where).toEqual(where)
  })

  it('traz o estado do vínculo de cada roteiro e o preço para guia aprovado', async () => {
    db.tourPackage.count.mockResolvedValue(3)
    db.tourPackage.findMany.mockResolvedValue([
      pkgRow({ id: 'a' }),
      pkgRow({ id: 'b' }),
      pkgRow({ id: 'c' }),
    ])
    db.packageGuide.findMany.mockResolvedValue([
      { packageId: 'a', status: 'PENDING' },
      { packageId: 'b', status: 'ACCEPTED' },
      { packageId: 'c', status: 'LEFT' },
    ])
    db.destination.findMany.mockResolvedValue([{ slug: 'serra', title: 'Serra' }])

    const res = await app.inject({
      method: 'GET',
      url: '/guides/me/package-catalog',
      headers: auth(),
    })

    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body).toMatchObject({
      approved: true,
      total: 3,
      page: 1,
      pageSize: 12,
      destinations: [{ slug: 'serra', title: 'Serra' }],
    })
    expect(body.items.map((i: any) => i.state)).toEqual(['PENDING', 'IN', 'NONE'])
    expect(body.items[0]).toEqual({
      id: 'a',
      name: 'Trilha',
      photo: 'https://img/1.jpg',
      tenantSlug: 'agencia-y',
      tenantName: 'Agência Y',
      destinationSlug: 'serra',
      destinationTitle: 'Serra',
      state: 'PENDING',
      price: 600,
      extraGuidePrice: 150,
    })
  })

  it('guia não aprovado não recebe preço', async () => {
    db.user.findUnique.mockResolvedValue({ approvalStatus: 'PENDING' })
    db.tourPackage.count.mockResolvedValue(1)
    db.tourPackage.findMany.mockResolvedValue([pkgRow()])

    const res = await app.inject({
      method: 'GET',
      url: '/guides/me/package-catalog',
      headers: auth(),
    })

    expect(res.json().approved).toBe(false)
    const item = res.json().items[0]
    expect(item).not.toHaveProperty('price')
    expect(item).not.toHaveProperty('extraGuidePrice')
  })

  it('busca longa demais → 400', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/guides/me/package-catalog?q=${'a'.repeat(81)}`,
      headers: auth(),
    })
    expect(res.statusCode).toBe(400)
  })
})
