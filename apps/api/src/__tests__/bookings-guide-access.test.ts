import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import { buildApp } from './helpers/build-app'
import { bookingsRoutes } from '../modules/bookings/bookings.routes'

// A reserva é do guia do horário: ele confirma e cancela mesmo sendo de outra agência;
// o dono CONDUTOR só responde pelos horários dele e pelos legados sem guia.
vi.mock('../modules/notifications/booking-events', () => ({
  notifyBookingEvent: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('../services/payment.service', () => ({
  createPixPayment: vi.fn(),
  cancelPixPayment: vi.fn(),
  getPaymentStatus: vi.fn(),
}))
vi.mock('../modules/bookings/cancel-booking', () => ({
  cancelBooking: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('../database', () => ({
  default: {
    tenant: { findUnique: vi.fn() },
    user: { findUnique: vi.fn() },
    guideProfile: { findUnique: vi.fn() },
    booking: { findFirst: vi.fn(), updateMany: vi.fn(), findUniqueOrThrow: vi.fn() },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  },
}))

import prisma from '../database'
import { cancelBooking } from '../modules/bookings/cancel-booking'

const db = prisma as any
const app = buildApp(bookingsRoutes)
const TENANT = { id: 'tenant-1', slug: 'capivara' }

beforeAll(() => app.ready())
afterAll(() => app.close())

const profiles: Record<string, string> = { 'cond-1': 'gp-dono', 'guia-x': 'gp-x', 'guia-z': 'gp-z' }

beforeEach(() => {
  vi.clearAllMocks()
  db.tenant.findUnique.mockResolvedValue(TENANT)
  db.guideProfile.findUnique.mockImplementation(async ({ where }: any) =>
    profiles[where.userId] ? { id: profiles[where.userId] } : null,
  )
  db.booking.updateMany.mockResolvedValue({ count: 1 })
  db.booking.findUniqueOrThrow.mockResolvedValue({ id: 'b1', status: 'CONFIRMED' })
})

function token(role: string, tenantId: string, sub: string) {
  return { authorization: `Bearer ${app.jwt.sign({ sub, role, tenantId, name: 'T' })}` }
}
const participante = () => token('CONDUTOR', 'tenant-2', 'guia-x')
const dono = () => token('CONDUTOR', 'tenant-1', 'cond-1')

function reserva(guideId: string | null, status = 'PENDING') {
  return {
    id: 'b1',
    tenantId: 'tenant-1',
    status,
    paymentId: null,
    slot: {
      guideId,
      startsAt: new Date(Date.now() + 2 * 86_400_000),
      package: { conductorId: 'cond-1' },
    },
  }
}

const confirm = (headers: Record<string, string>) =>
  app.inject({ method: 'PATCH', url: '/tenants/capivara/bookings/b1/confirm', headers })
const cancel = (headers: Record<string, string>) =>
  app.inject({ method: 'PATCH', url: '/tenants/capivara/bookings/b1/cancel', headers })

describe('confirmar reserva — guia do horário', () => {
  it('participante de outra agência confirma reserva do horário dele → 200', async () => {
    db.booking.findFirst.mockResolvedValue(reserva('gp-x'))
    const res = await confirm(participante())
    expect(res.statusCode).toBe(200)
    expect(db.booking.updateMany).toHaveBeenCalled()
  })

  it('dono CONDUTOR não confirma reserva do horário do participante → 403', async () => {
    db.booking.findFirst.mockResolvedValue(reserva('gp-x'))
    const res = await confirm(dono())
    expect(res.statusCode).toBe(403)
    expect(db.booking.updateMany).not.toHaveBeenCalled()
  })

  it('dono CONDUTOR confirma reserva de horário legado sem guia → 200', async () => {
    db.booking.findFirst.mockResolvedValue(reserva(null))
    const res = await confirm(dono())
    expect(res.statusCode).toBe(200)
  })

  it('participante não confirma reserva do horário do dono → 403', async () => {
    db.booking.findFirst.mockResolvedValue(reserva('gp-dono'))
    const res = await confirm(participante())
    expect(res.statusCode).toBe(403)
    expect(db.booking.updateMany).not.toHaveBeenCalled()
  })

  it('outro guia da mesma agência → 403', async () => {
    db.booking.findFirst.mockResolvedValue(reserva('gp-x'))
    const res = await confirm(token('CONDUTOR', 'tenant-1', 'guia-z'))
    expect(res.statusCode).toBe(403)
  })

  it('ADMIN da agência dona confirma qualquer reserva → 200', async () => {
    db.booking.findFirst.mockResolvedValue(reserva('gp-x'))
    const res = await confirm(token('ADMIN', 'tenant-1', 'admin-1'))
    expect(res.statusCode).toBe(200)
  })

  it('ADMIN de outra agência continua barrado → 403', async () => {
    db.booking.findFirst.mockResolvedValue(reserva('gp-x'))
    const res = await confirm(token('ADMIN', 'tenant-2', 'admin-2'))
    expect(res.statusCode).toBe(403)
    expect(db.booking.updateMany).not.toHaveBeenCalled()
  })
})

describe('cancelar reserva — guia do horário', () => {
  it('participante de outra agência cancela reserva do horário dele → 200', async () => {
    db.booking.findFirst.mockResolvedValue(reserva('gp-x'))
    const res = await cancel(participante())
    expect(res.statusCode).toBe(200)
    expect(cancelBooking).toHaveBeenCalled()
  })

  it('dono CONDUTOR não cancela reserva do horário do participante → 403', async () => {
    db.booking.findFirst.mockResolvedValue(reserva('gp-x'))
    const res = await cancel(dono())
    expect(res.statusCode).toBe(403)
    expect(cancelBooking).not.toHaveBeenCalled()
  })

  it('participante não cancela reserva do horário do dono → 403', async () => {
    db.booking.findFirst.mockResolvedValue(reserva('gp-dono'))
    const res = await cancel(participante())
    expect(res.statusCode).toBe(403)
    expect(cancelBooking).not.toHaveBeenCalled()
  })
})
