import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest'

// Guia participante: aceito no roteiro de outro dono, abre e mexe só nos próprios horários.
vi.mock('../../database', () => {
  const db: Record<string, any> = {
    tenant: { findUnique: vi.fn() },
    user: { findUnique: vi.fn() },
    guideProfile: { findUnique: vi.fn() },
    tourPackage: { findFirst: vi.fn() },
    packageGuide: { findFirst: vi.fn(), findMany: vi.fn() },
    departureSlot: {
      create: vi.fn(),
      createMany: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    booking: { count: vi.fn(), findMany: vi.fn() },
  }
  db.$transaction = vi.fn(async (fn: any) => fn(db))
  db.$queryRaw = vi.fn()
  return { default: db }
})

vi.mock('../bookings/cancel-booking', () => ({
  cancelBooking: vi.fn().mockResolvedValue(undefined),
}))

import { buildApp } from '../../__tests__/helpers/build-app'
import { packagesRoutes } from './packages.routes'
import prisma from '../../database'

const db = prisma as any
const app = buildApp(packagesRoutes)

beforeAll(() => app.ready())
afterAll(() => app.close())

const TENANT_A = { id: 'tenant-a', slug: 'agencia-a', approvalStatus: 'APPROVED' }
const pkg = {
  id: 'p1',
  tenantId: 'tenant-a',
  conductorId: 'cond-1',
  active: true,
  publishedAt: new Date('2026-01-01'),
  duration: 2,
  durationMaxHours: null,
  bufferMinutes: 0,
}

// Perfis: dono (cond-1 → gp-dono), participante de outra agência (guia-x → gp-x), outro guia
const profiles: Record<string, { id: string; userId: string; user: { approvalStatus: string } }> = {
  'cond-1': { id: 'gp-dono', userId: 'cond-1', user: { approvalStatus: 'APPROVED' } },
  'guia-x': { id: 'gp-x', userId: 'guia-x', user: { approvalStatus: 'APPROVED' } },
  'guia-z': { id: 'gp-z', userId: 'guia-z', user: { approvalStatus: 'APPROVED' } },
}

function auth(role: string, tenantId: string, sub: string) {
  db.user.findUnique.mockResolvedValue({ role, approvalStatus: 'APPROVED' })
  const t = app.jwt.sign({ sub, role, tenantId, name: 'Teste', approvalStatus: 'APPROVED' })
  return { authorization: `Bearer ${t}` }
}
const participante = () => auth('CONDUTOR', 'tenant-b', 'guia-x')
const dono = () => auth('CONDUTOR', 'tenant-a', 'cond-1')

const future = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString()

beforeEach(() => {
  vi.resetAllMocks()
  db.$transaction.mockImplementation(async (fn: any) => fn(db))
  db.tenant.findUnique.mockResolvedValue(TENANT_A)
  db.tourPackage.findFirst.mockResolvedValue(pkg)
  db.guideProfile.findUnique.mockImplementation(async ({ where }: any) => {
    if (where.userId) return profiles[where.userId] ?? null
    return Object.values(profiles).find((p) => p.id === where.id) ?? null
  })
  // Aceite válido por padrão (checagem de acesso e de escala)
  db.packageGuide.findFirst.mockResolvedValue({ id: 'link-1' })
  db.departureSlot.findMany.mockResolvedValue([])
})

describe('barreira de tenant — exceção só para guia nas rotas de horário', () => {
  it('ADMIN de outro tenant continua barrado nas rotas de horário', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/agencia-a/packages/p1/slots/manage',
      headers: auth('ADMIN', 'tenant-b', 'admin-b'),
    })
    expect(res.statusCode).toBe(403)
    expect(db.departureSlot.findMany).not.toHaveBeenCalled()
  })

  it('guia de outro tenant continua barrado em rota de gestão sem a exceção', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/agencia-a/manage/packages',
      headers: participante(),
    })
    expect(res.statusCode).toBe(403)
    expect(res.json().message).toBe('Acesso negado a este tenant')
  })
})

describe('POST slots — guia participante', () => {
  it('participante de outra agência abre horário para si sem informar guideId → 201', async () => {
    db.departureSlot.create.mockImplementation(async ({ data }: any) => ({ id: 's-new', ...data }))
    const res = await app.inject({
      method: 'POST',
      url: '/tenants/agencia-a/packages/p1/slots',
      headers: participante(),
      payload: { startsAt: future, maxGuides: 1 },
    })
    expect(res.statusCode).toBe(201)
    expect(db.departureSlot.create.mock.calls[0][0].data.guideId).toBe('gp-x')
  })

  it('sem aceite válido (pendente, recusado, saiu ou roteiro fora do ar) → 403 sem criar', async () => {
    db.packageGuide.findFirst.mockResolvedValue(null)
    const res = await app.inject({
      method: 'POST',
      url: '/tenants/agencia-a/packages/p1/slots',
      headers: participante(),
      payload: { startsAt: future },
    })
    expect(res.statusCode).toBe(403)
    expect(db.departureSlot.create).not.toHaveBeenCalled()
  })

  it('participante tentando escalar outro guia → 403 sem criar', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/tenants/agencia-a/packages/p1/slots',
      headers: participante(),
      payload: { startsAt: future, guideId: 'gp-z' },
    })
    expect(res.statusCode).toBe(403)
    expect(res.json().message).toBe('Guia só pode abrir datas na própria agenda')
    expect(db.departureSlot.create).not.toHaveBeenCalled()
  })

  it('ADMIN sem guideId → 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/tenants/agencia-a/packages/p1/slots',
      headers: auth('ADMIN', 'tenant-a', 'admin-1'),
      payload: { startsAt: future },
    })
    expect(res.statusCode).toBe(400)
    expect(db.departureSlot.create).not.toHaveBeenCalled()
  })

  it('lote do participante grava os horários com o guia dele', async () => {
    db.departureSlot.createMany.mockResolvedValue({ count: 1 })
    const res = await app.inject({
      method: 'POST',
      url: '/tenants/agencia-a/packages/p1/slots/batch',
      headers: participante(),
      payload: {
        startDate: '2027-01-04',
        endDate: '2027-01-10',
        timeOfDay: '08:00',
        daysOfWeek: [1],
      },
    })
    expect(res.statusCode).toBe(201)
    expect(db.departureSlot.createMany.mock.calls[0][0].data[0].guideId).toBe('gp-x')
  })
})

describe('listagens — cada guia vê a própria agenda', () => {
  it('participante lista só os horários dele', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/agencia-a/packages/p1/slots/manage',
      headers: participante(),
    })
    expect(res.statusCode).toBe(200)
    expect(db.departureSlot.findMany.mock.calls[0][0].where.AND).toEqual([{ guideId: 'gp-x' }])
  })

  it('dono lista os dele e os legados sem guia, não os do participante', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/agencia-a/packages/p1/slots/manage',
      headers: dono(),
    })
    expect(res.statusCode).toBe(200)
    expect(db.departureSlot.findMany.mock.calls[0][0].where.AND).toEqual([
      { OR: [{ guideId: 'gp-dono' }, { guideId: null }] },
    ])
  })

  it('ADMIN do tenant lista todos', async () => {
    await app.inject({
      method: 'GET',
      url: '/tenants/agencia-a/packages/p1/slots/manage',
      headers: auth('ADMIN', 'tenant-a', 'admin-1'),
    })
    expect(db.departureSlot.findMany.mock.calls[0][0].where.AND).toEqual([{}])
  })

  it('calendário do participante filtra pelos horários dele', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/agencia-a/packages/p1/slots/calendar?month=2027-01',
      headers: participante(),
    })
    expect(res.statusCode).toBe(200)
    expect(db.departureSlot.findMany.mock.calls[0][0].where.AND).toEqual([{ guideId: 'gp-x' }])
  })

  it('guias escaláveis para o participante: só ele', async () => {
    db.packageGuide.findMany.mockResolvedValue([])
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/agencia-a/packages/p1/assignable-guides',
      headers: participante(),
    })
    expect(res.statusCode).toBe(200)
    expect(db.packageGuide.findMany.mock.calls[0][0].where.guideId).toBe('gp-x')
  })

  it('sem acesso → 403', async () => {
    db.packageGuide.findFirst.mockResolvedValue(null)
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/agencia-a/packages/p1/slots/manage',
      headers: participante(),
    })
    expect(res.statusCode).toBe(403)
  })
})

describe('IDOR — mexer em horário de outro guia', () => {
  const slotDe = (guideId: string | null) => ({
    id: 's1',
    guideId,
    status: 'OPEN',
    booked: 0,
    startsAt: new Date(future),
    package: { ...pkg },
  })

  it('participante editando horário do dono → 404 sem tocar no banco', async () => {
    db.departureSlot.findFirst.mockResolvedValue(slotDe('gp-dono'))
    const res = await app.inject({
      method: 'PATCH',
      url: '/tenants/agencia-a/packages/p1/slots/s1',
      headers: participante(),
      payload: { maxGuides: 2 },
    })
    expect(res.statusCode).toBe(404)
    expect(db.$queryRaw).not.toHaveBeenCalled()
    expect(db.departureSlot.update).not.toHaveBeenCalled()
  })

  it('participante editando horário legado sem guia → 404', async () => {
    db.departureSlot.findFirst.mockResolvedValue(slotDe(null))
    const res = await app.inject({
      method: 'PATCH',
      url: '/tenants/agencia-a/packages/p1/slots/s1',
      headers: participante(),
      payload: { maxGuides: 2 },
    })
    expect(res.statusCode).toBe(404)
  })

  it('dono editando horário do participante → 404', async () => {
    db.departureSlot.findFirst.mockResolvedValue(slotDe('gp-x'))
    const res = await app.inject({
      method: 'PATCH',
      url: '/tenants/agencia-a/packages/p1/slots/s1',
      headers: dono(),
      payload: { maxGuides: 2 },
    })
    expect(res.statusCode).toBe(404)
    expect(db.departureSlot.update).not.toHaveBeenCalled()
  })

  it('participante editando o próprio horário → 200', async () => {
    db.departureSlot.findFirst.mockResolvedValue(slotDe('gp-x'))
    db.$queryRaw.mockResolvedValue([
      {
        status: 'OPEN',
        booked: 0,
        capacity: 8,
        maxGuides: 1,
        guideId: 'gp-x',
        startsAt: new Date(future),
      },
    ])
    db.departureSlot.update.mockResolvedValue({ id: 's1', maxGuides: 2 })
    const res = await app.inject({
      method: 'PATCH',
      url: '/tenants/agencia-a/packages/p1/slots/s1',
      headers: participante(),
      payload: { maxGuides: 2 },
    })
    expect(res.statusCode).toBe(200)
  })

  it('participante fechando horário do dono → 404 sem cancelar', async () => {
    db.departureSlot.findFirst.mockResolvedValue(slotDe('gp-dono'))
    const res = await app.inject({
      method: 'DELETE',
      url: '/tenants/agencia-a/packages/p1/slots/s1',
      headers: participante(),
    })
    expect(res.statusCode).toBe(404)
    expect(db.departureSlot.update).not.toHaveBeenCalled()
  })

  it('dono fechando horário do participante → 404 sem cancelar', async () => {
    db.departureSlot.findFirst.mockResolvedValue(slotDe('gp-x'))
    const res = await app.inject({
      method: 'DELETE',
      url: '/tenants/agencia-a/packages/p1/slots/s1',
      headers: dono(),
    })
    expect(res.statusCode).toBe(404)
    expect(db.departureSlot.update).not.toHaveBeenCalled()
  })

  it('bloquear dia: participante só alcança os próprios horários', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/tenants/agencia-a/packages/p1/slots/block',
      headers: participante(),
      payload: { dates: ['2027-01-04'] },
    })
    expect(res.statusCode).toBe(200)
    expect(db.departureSlot.findMany.mock.calls[0][0].where.AND).toEqual([{ guideId: 'gp-x' }])
  })
})
