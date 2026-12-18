/**
 * booking-public-get.test.ts
 *
 * GET /tenants/:slug/bookings/:id?email= — público (checkout, polling e confirmação
 * do turista convidado). Autoriza por id (cuid) + e-mail; 404 opaco para ambos.
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import type { Mock } from 'vitest'
import Fastify from 'fastify'
import rateLimit from '@fastify/rate-limit'
import { buildApp } from './helpers/build-app'
import { bookingsRoutes } from '../modules/bookings/bookings.routes'

vi.mock('../services/payment.service', () => ({ createPixPayment: vi.fn() }))
vi.mock('../shared/email', () => ({ getResend: vi.fn(() => null) }))
vi.mock('../database', () => ({
  default: {
    tenant: { findUnique: vi.fn() },
    user: { findUnique: vi.fn() },
    booking: { findFirst: vi.fn(), findMany: vi.fn() },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(),
  },
}))

import prisma from '../database'

const db = prisma as unknown as {
  tenant: { findUnique: Mock }
  user: { findUnique: Mock }
  booking: { findFirst: Mock; findMany: Mock }
}

const app = buildApp(bookingsRoutes)
const TENANT = { id: 'tenant-1', slug: 'capivara' }
const BOOKING = {
  id: 'ckbooking0000000000ab1234',
  tenantId: TENANT.id,
  status: 'PENDING',
  customerName: 'João',
  customerEmail: 'Joao@Example.com',
  customerPhone: '11999999999',
  customerCpfHash: 'hash',
  cancelToken: 'secret-cancel-token',
  pax: 2,
  qrCode: 'qr',
  paymentUrl: 'https://mp/pay',
  expiresAt: new Date(),
  slot: { startsAt: new Date(), package: { name: 'Trilha' } },
}

beforeAll(() => app.ready())
afterAll(() => app.close())
beforeEach(() => {
  vi.resetAllMocks()
  db.tenant.findUnique.mockResolvedValue(TENANT)
})

const url = (email: string) =>
  `/tenants/capivara/bookings/${BOOKING.id}?email=${encodeURIComponent(email)}`

describe('GET /tenants/:slug/bookings/:id (público)', () => {
  it('turista sem JWT recebe a reserva com e-mail correto (case-insensitive)', async () => {
    db.booking.findFirst.mockResolvedValue(BOOKING)
    const res = await app.inject({ method: 'GET', url: url('joao@example.com') })

    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body).toMatchObject({ id: BOOKING.id, status: 'PENDING', qrCode: 'qr', pax: 2 })
    expect(body.slot.package.name).toBe('Trilha')
  })

  it('não expõe CPF, telefone nem cancelToken', async () => {
    db.booking.findFirst.mockResolvedValue(BOOKING)
    const body = (await app.inject({ method: 'GET', url: url('joao@example.com') })).json()

    expect(body).not.toHaveProperty('customerCpfHash')
    expect(body).not.toHaveProperty('customerPhone')
    expect(body).not.toHaveProperty('cancelToken')
  })

  it('e-mail diferente → 404 opaco', async () => {
    db.booking.findFirst.mockResolvedValue(BOOKING)
    const res = await app.inject({ method: 'GET', url: url('outro@example.com') })
    expect(res.statusCode).toBe(404)
  })

  it('reserva inexistente → 404', async () => {
    db.booking.findFirst.mockResolvedValue(null)
    const res = await app.inject({ method: 'GET', url: url('joao@example.com') })
    expect(res.statusCode).toBe(404)
  })

  it('sem e-mail → 400', async () => {
    const res = await app.inject({ method: 'GET', url: `/tenants/capivara/bookings/${BOOKING.id}` })
    expect(res.statusCode).toBe(400)
  })
})

describe('GET /tenants/:slug/bookings (painel)', () => {
  it('SUPER_ADMIN no painel da agência vê as reservas (antes: 403)', async () => {
    db.user.findUnique.mockResolvedValue({ role: 'SUPER_ADMIN' })
    db.booking.findMany.mockResolvedValue([])
    const token = app.jwt.sign({
      sub: 'sa',
      role: 'SUPER_ADMIN',
      tenantId: 'plataforma',
      name: 'SA',
    })
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/capivara/bookings',
      headers: { authorization: `Bearer ${token}` },
    })
    expect(res.statusCode).toBe(200)
  })
})

describe('GET /tenants/:slug/bookings/:id — limite de requisições (polling do checkout)', () => {
  const OTHER_ID = 'ckbooking0000000000ab9999'
  const urlFor = (id: string) => `/tenants/capivara/bookings/${id}?email=joao%40example.com`

  // App novo por teste: o estado do rate-limit não vaza entre testes.
  async function buildRateLimitedApp() {
    const rlApp = Fastify({ logger: false, trustProxy: true })
    await rlApp.register(rateLimit, { global: true, max: 100, timeWindow: '1 minute' })
    await rlApp.register(bookingsRoutes)
    await rlApp.ready()
    return rlApp
  }

  beforeEach(() => {
    db.booking.findFirst.mockResolvedValue(BOOKING)
  })

  it('uma sessão de checkout (181 consultas da mesma reserva) não recebe 429', async () => {
    const rlApp = await buildRateLimitedApp()
    for (let i = 0; i < 181; i++) {
      const res = await rlApp.inject({ method: 'GET', url: urlFor(BOOKING.id) })
      expect(res.statusCode).toBe(200)
    }
    await rlApp.close()
  })

  it('a 241ª consulta da mesma reserva em 15 min recebe 429', async () => {
    const rlApp = await buildRateLimitedApp()
    let last = 0
    for (let i = 0; i < 241; i++) {
      last = (await rlApp.inject({ method: 'GET', url: urlFor(BOOKING.id) })).statusCode
    }
    expect(last).toBe(429)
    await rlApp.close()
  })

  it('consultas de outra reserva no mesmo IP usam outro balde', async () => {
    const rlApp = await buildRateLimitedApp()
    for (let i = 0; i < 240; i++) {
      await rlApp.inject({ method: 'GET', url: urlFor(BOOKING.id) })
    }
    const res = await rlApp.inject({ method: 'GET', url: urlFor(OTHER_ID) })
    expect(res.statusCode).toBe(200)
    await rlApp.close()
  })
})

describe('pixFixo nas respostas de reserva', () => {
  it('GET /tenants/:slug/bookings/:id traz pixFixo', async () => {
    db.booking.findFirst.mockResolvedValue({ ...BOOKING, paymentId: null })
    const fixo = (await app.inject({ method: 'GET', url: url('joao@example.com') })).json()
    expect(fixo.pixFixo).toBe(true)

    db.booking.findFirst.mockResolvedValue({ ...BOOKING, paymentId: 'mp-1' })
    const mp = (await app.inject({ method: 'GET', url: url('joao@example.com') })).json()
    expect(mp.pixFixo).toBe(false)
  })

  it('itens de GET /tenants/:slug/bookings trazem pixFixo sem expor o código PIX', async () => {
    db.user.findUnique.mockResolvedValue({ role: 'SUPER_ADMIN' })
    db.booking.findMany.mockResolvedValue([
      { id: 'b1', amount: 10, paymentId: null, qrCode: '000201', status: 'PENDING' },
      { id: 'b2', amount: 10, paymentId: 'mp-1', qrCode: 'qr', status: 'PENDING' },
    ])
    const token = app.jwt.sign({ sub: 'sa', role: 'SUPER_ADMIN', tenantId: 'x', name: 'SA' })
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/capivara/bookings',
      headers: { authorization: `Bearer ${token}` },
    })
    expect(res.statusCode).toBe(200)
    const [b1, b2] = res.json().data
    expect(b1.pixFixo).toBe(true)
    expect(b2.pixFixo).toBe(false)
    expect(b1).not.toHaveProperty('qrCode')
  })
})

describe('GET /admin/pix-bookings', () => {
  const tokenFor = (role: string) =>
    app.jwt.sign({ sub: 'u1', role, tenantId: 'plataforma', name: 'U' })
  const get = (role: string) =>
    app.inject({
      method: 'GET',
      url: '/admin/pix-bookings',
      headers: { authorization: `Bearer ${tokenFor(role)}` },
    })

  it('sem token → 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/admin/pix-bookings' })
    expect(res.statusCode).toBe(401)
  })

  it.each(['ADMIN', 'PLATFORM_ADMIN', 'CONDUTOR', 'CLIENTE'])('%s → 403', async (role) => {
    db.user.findUnique.mockResolvedValue({ role })
    expect((await get(role)).statusCode).toBe(403)
  })

  it('SUPER_ADMIN: reservas PENDING de PIX fixo de todas as agências, mais antigas primeiro', async () => {
    db.user.findUnique.mockResolvedValue({ role: 'SUPER_ADMIN' })
    const createdAt = new Date('2026-12-18T10:00:00Z')
    const expiresAt = new Date('2026-12-18T22:00:00Z')
    const startsAt = new Date('2026-12-25T08:00:00Z')
    db.booking.findMany.mockResolvedValue([
      {
        id: 'b1',
        customerName: 'Maria',
        customerEmail: 'maria@exemplo.com',
        customerPhone: '86999990000',
        pax: 2,
        amount: '300.00',
        createdAt,
        expiresAt,
        tenant: { slug: 'capivara' },
        slot: { startsAt, package: { name: 'Pedra Furada' } },
      },
    ])

    const res = await get('SUPER_ADMIN')

    expect(res.statusCode).toBe(200)
    expect(db.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'PENDING', paymentId: null, qrCode: { not: null } },
        orderBy: { createdAt: 'asc' },
      }),
    )
    const select = db.booking.findMany.mock.calls[0][0].select
    expect(select).not.toHaveProperty('customerCpfHash')
    expect(select).not.toHaveProperty('cancelToken')
    expect(res.json()).toEqual({
      bookings: [
        {
          id: 'b1',
          tenantSlug: 'capivara',
          customerName: 'Maria',
          customerEmail: 'maria@exemplo.com',
          customerPhone: '86999990000',
          pax: 2,
          amount: 300,
          createdAt: createdAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
          packageName: 'Pedra Furada',
          slotStartsAt: startsAt.toISOString(),
        },
      ],
    })
  })
})
