import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import type { Mock } from 'vitest'
import { buildApp } from './helpers/build-app'
import { bookingsRoutes } from '../modules/bookings/bookings.routes'

vi.mock('../modules/notifications/booking-events', () => ({
  notifyBookingEvent: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../services/payment.service', () => ({
  createPixPayment: vi.fn(),
  cancelPixPayment: vi.fn(),
  getPaymentStatus: vi.fn(),
}))

const sendEmail = vi.hoisted(() => vi.fn())
vi.mock('../shared/email', () => ({
  getResend: () => ({ emails: { send: sendEmail } }),
  getEmailFrom: () => 'CAPI <teste@site.example>',
}))

vi.mock('../database', () => ({
  default: {
    tenant: { findUnique: vi.fn() },
    booking: { findFirst: vi.fn(), updateMany: vi.fn(), findUniqueOrThrow: vi.fn() },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
    user: { findUnique: vi.fn() },
  },
}))

import prisma from '../database'
import { notifyBookingEvent } from '../modules/notifications/booking-events'
import { cancelPixPayment, getPaymentStatus } from '../services/payment.service'

const db = prisma as unknown as {
  tenant: { findUnique: Mock }
  booking: { findFirst: Mock; updateMany: Mock; findUniqueOrThrow: Mock }
  auditLog: { create: Mock }
}

function pending(over = {}) {
  return {
    id: 'b1',
    tenantId: 'tenant-1',
    status: 'PENDING',
    paymentId: 'mp-1',
    slot: null,
    ...over,
  }
}

const app = buildApp(bookingsRoutes)
const TENANT = { id: 'tenant-1', slug: 'capivara' }
let adminToken: string

beforeAll(async () => {
  await app.ready()
  adminToken = app.jwt.sign({ sub: 'admin-1', role: 'ADMIN', tenantId: TENANT.id, name: 'Admin' })
})
afterAll(() => app.close())

beforeEach(() => {
  vi.clearAllMocks()
  db.tenant.findUnique.mockResolvedValue(TENANT)
})

function confirm() {
  return app.inject({
    method: 'PATCH',
    url: '/tenants/capivara/bookings/b1/confirm',
    headers: { authorization: `Bearer ${adminToken}` },
  })
}

describe('PATCH /tenants/:slug/bookings/:id/confirm', () => {
  it('PENDING → confirma com updateMany guardado e notifica', async () => {
    db.booking.findFirst.mockResolvedValue(pending({ paymentId: null }))
    db.booking.updateMany.mockResolvedValue({ count: 1 })
    db.booking.findUniqueOrThrow.mockResolvedValue({
      id: 'b1',
      status: 'CONFIRMED',
      customerCpfHash: 'h',
      customerPhone: '1',
    })

    const res = await confirm()

    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ id: 'b1', status: 'CONFIRMED' })
    expect(db.booking.updateMany).toHaveBeenCalledWith({
      where: { id: 'b1', status: 'PENDING' },
      data: { status: 'CONFIRMED', confirmedAt: expect.any(Date) },
    })
    expect(notifyBookingEvent).toHaveBeenCalledWith(expect.anything(), 'b1', 'confirmed')
  })

  it('confirmada concorrentemente (count 0) → 400 e sem notificação', async () => {
    db.booking.findFirst.mockResolvedValue(pending({ paymentId: null }))
    db.booking.updateMany.mockResolvedValue({ count: 0 })

    const res = await confirm()

    expect(res.statusCode).toBe(400)
    expect(res.json().message).toBe('Apenas reservas pendentes podem ser confirmadas')
    expect(notifyBookingEvent).not.toHaveBeenCalled()
  })

  it('não PENDING → 400 sem tentar atualizar', async () => {
    db.booking.findFirst.mockResolvedValue(pending({ status: 'CONFIRMED', paymentId: null }))
    const res = await confirm()
    expect(res.statusCode).toBe(400)
    expect(db.booking.updateMany).not.toHaveBeenCalled()
    expect(notifyBookingEvent).not.toHaveBeenCalled()
  })
})

describe('confirmação pelo painel avisa o turista por e-mail', () => {
  it('envia o e-mail de reserva confirmada sem falar em pagamento', async () => {
    sendEmail.mockResolvedValue({ data: null, error: { message: 'domínio não verificado' } })
    db.booking.findFirst.mockResolvedValue(
      pending({
        paymentId: null,
        slot: {
          startsAt: new Date('2027-01-10T12:00:00Z'),
          package: { conductorId: 'g1', name: 'Trilha da Serra', conductor: { name: 'Pedro' } },
        },
      }),
    )
    db.booking.updateMany.mockResolvedValue({ count: 1 })
    db.booking.findUniqueOrThrow.mockResolvedValue({
      id: 'b1',
      status: 'CONFIRMED',
      customerName: 'Ana',
      customerEmail: 'ana@example.com',
    })

    const res = await confirm()

    // Resend recusando ({ error }) não derruba a confirmação
    expect(res.statusCode).toBe(200)
    expect(sendEmail).toHaveBeenCalledTimes(1)
    const mail = sendEmail.mock.calls[0][0]
    expect(mail.to).toEqual(['ana@example.com'])
    expect(mail.subject).toBe('Reserva confirmada — CAPI')
    expect(mail.text).toContain('Trilha da Serra')
    expect(mail.text).toContain('Pedro')
    expect(mail.text).not.toContain('pagamento')
  })
})

describe('confirmação manual e o PIX pendente', () => {
  it('cancela o PIX, limpa o paymentId e grava auditoria', async () => {
    db.booking.findFirst.mockResolvedValue(pending())
    ;(cancelPixPayment as Mock).mockResolvedValue(undefined)
    db.booking.updateMany.mockResolvedValue({ count: 1 })
    db.booking.findUniqueOrThrow.mockResolvedValue({ id: 'b1', status: 'CONFIRMED' })

    const res = await confirm()

    expect(res.statusCode).toBe(200)
    expect(cancelPixPayment).toHaveBeenCalledWith('mp-1')
    expect(db.booking.updateMany).toHaveBeenCalledWith({
      where: { id: 'b1', status: 'PENDING' },
      data: { status: 'CONFIRMED', paymentId: null, qrCode: null, confirmedAt: expect.any(Date) },
    })
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({
      action: 'booking.confirmed_manually',
      targetId: 'b1',
      metadata: { actorId: 'admin-1', previousPaymentId: 'mp-1', paymentKept: false },
    })
  })

  it('PIX não cancelou e o pagamento está aprovado → confirma mantendo o paymentId', async () => {
    db.booking.findFirst.mockResolvedValue(pending())
    ;(cancelPixPayment as Mock).mockRejectedValue(new Error('HTTP 400'))
    ;(getPaymentStatus as Mock).mockResolvedValue('approved')
    db.booking.updateMany.mockResolvedValue({ count: 1 })
    db.booking.findUniqueOrThrow.mockResolvedValue({ id: 'b1', status: 'CONFIRMED' })

    const res = await confirm()

    expect(res.statusCode).toBe(200)
    expect(db.booking.updateMany).toHaveBeenCalledWith({
      where: { id: 'b1', status: 'PENDING' },
      data: { status: 'CONFIRMED', confirmedAt: expect.any(Date) },
    })
    expect(db.auditLog.create.mock.calls[0][0].data.metadata).toMatchObject({
      previousPaymentId: null,
      paymentKept: true,
    })
  })

  it.each([['cancelled'], ['rejected']])(
    'PIX não cancelou porque já está %s no MP → confirma e limpa o paymentId',
    async (status) => {
      db.booking.findFirst.mockResolvedValue(pending())
      ;(cancelPixPayment as Mock).mockRejectedValue(new Error('HTTP 400'))
      ;(getPaymentStatus as Mock).mockResolvedValue(status)
      db.booking.updateMany.mockResolvedValue({ count: 1 })
      db.booking.findUniqueOrThrow.mockResolvedValue({ id: 'b1', status: 'CONFIRMED' })

      const res = await confirm()

      expect(res.statusCode).toBe(200)
      expect(db.booking.updateMany).toHaveBeenCalledWith({
        where: { id: 'b1', status: 'PENDING' },
        data: { status: 'CONFIRMED', paymentId: null, qrCode: null, confirmedAt: expect.any(Date) },
      })
      expect(db.auditLog.create.mock.calls[0][0].data.metadata).toMatchObject({
        previousPaymentId: 'mp-1',
        paymentKept: false,
      })
    },
  )

  it.each([['pending'], ['in_process'], [null]])(
    'PIX não cancelou e o pagamento está %s → 502 e reserva continua PENDING',
    async (status) => {
      db.booking.findFirst.mockResolvedValue(pending())
      ;(cancelPixPayment as Mock).mockRejectedValue(new Error('HTTP 500'))
      ;(getPaymentStatus as Mock).mockResolvedValue(status)

      const res = await confirm()

      expect(res.statusCode).toBe(502)
      expect(res.json().message).toBe(
        'Não foi possível cancelar a cobrança PIX desta reserva. Tente novamente.',
      )
      expect(db.booking.updateMany).not.toHaveBeenCalled()
      expect(notifyBookingEvent).not.toHaveBeenCalled()
    },
  )

  it('a consulta ao pagamento também falha → 502 e reserva continua PENDING', async () => {
    db.booking.findFirst.mockResolvedValue(pending())
    ;(cancelPixPayment as Mock).mockRejectedValue(new Error('HTTP 500'))
    ;(getPaymentStatus as Mock).mockRejectedValue(new Error('timeout'))

    const res = await confirm()

    expect(res.statusCode).toBe(502)
    expect(db.booking.updateMany).not.toHaveBeenCalled()
  })

  it('reserva sem paymentId → confirma sem chamar o MP', async () => {
    db.booking.findFirst.mockResolvedValue(pending({ paymentId: null }))
    db.booking.updateMany.mockResolvedValue({ count: 1 })
    db.booking.findUniqueOrThrow.mockResolvedValue({ id: 'b1', status: 'CONFIRMED' })

    const res = await confirm()

    expect(res.statusCode).toBe(200)
    expect(cancelPixPayment).not.toHaveBeenCalled()
    expect(db.booking.updateMany).toHaveBeenCalledWith({
      where: { id: 'b1', status: 'PENDING' },
      data: { status: 'CONFIRMED', confirmedAt: expect.any(Date) },
    })
  })

  it('reserva mudou depois de o PIX ser cancelado → 409, sem notificação e sem auditoria', async () => {
    db.booking.findFirst.mockResolvedValue(pending())
    ;(cancelPixPayment as Mock).mockResolvedValue(undefined)
    db.booking.updateMany.mockResolvedValue({ count: 0 })

    const res = await confirm()

    expect(res.statusCode).toBe(409)
    expect(notifyBookingEvent).not.toHaveBeenCalled()
    expect(db.auditLog.create).not.toHaveBeenCalled()
  })
})

describe('PATCH /tenants/:slug/bookings/:id/confirm — PIX fixo', () => {
  const pixFixo = () => pending({ paymentId: null, qrCode: '000201-fixo' })
  const as = (role: string) =>
    app.inject({
      method: 'PATCH',
      url: '/tenants/capivara/bookings/b1/confirm',
      headers: {
        authorization: `Bearer ${app.jwt.sign({ sub: 'u1', role, tenantId: TENANT.id, name: 'U' })}`,
      },
    })

  // authenticate revalida no banco o papel de quem é da equipe da plataforma
  beforeEach(() => {
    ;(prisma as any).user.findUnique.mockImplementation(async () => ({ role: currentRole }))
  })
  let currentRole = 'ADMIN'

  it.each(['ADMIN', 'PLATFORM_ADMIN'])('%s recebe 403 e nada é alterado', async (role) => {
    currentRole = role
    db.booking.findFirst.mockResolvedValue(pixFixo())
    const res = await as(role)
    expect(res.statusCode).toBe(403)
    expect(res.json().message).toBe(
      'Pagamento por PIX fixo só pode ser confirmado pelo super-admin',
    )
    expect(db.booking.updateMany).not.toHaveBeenCalled()
  })

  it('SUPER_ADMIN confirma', async () => {
    currentRole = 'SUPER_ADMIN'
    db.booking.findFirst.mockResolvedValue(pixFixo())
    db.booking.updateMany.mockResolvedValue({ count: 1 })
    db.booking.findUniqueOrThrow.mockResolvedValue({ id: 'b1', status: 'CONFIRMED' })
    const res = await as('SUPER_ADMIN')
    expect(res.statusCode).toBe(200)
    expect(db.booking.updateMany).toHaveBeenCalledWith({
      where: { id: 'b1', status: 'PENDING' },
      data: { status: 'CONFIRMED', confirmedAt: expect.any(Date) },
    })
  })
})
