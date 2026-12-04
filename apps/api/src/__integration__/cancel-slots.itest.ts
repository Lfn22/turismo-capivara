import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest'

// Só o Prisma é real: Mercado Pago, e-mail e notificações ficam mockados
vi.mock('../services/payment.service', () => ({
  createPixPayment: vi.fn(),
  cancelPixPayment: vi.fn().mockResolvedValue(undefined),
  refundPayment: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('../shared/email', () => ({
  getResend: vi.fn(() => ({ emails: { send: vi.fn().mockResolvedValue({}) } })),
  getEmailFrom: vi.fn(() => 'CAPI <x@y>'),
}))
vi.mock('../modules/notifications/booking-events', () => ({
  notifyBookingEvent: vi.fn().mockResolvedValue(undefined),
}))

import type { Mock } from 'vitest'
import { randomBytes } from 'crypto'
import prisma from '../database'
import { createPixPayment, refundPayment } from '../services/payment.service'
import { createBooking, type CreateBookingInput } from '../modules/bookings/booking.service'
import { cancelFutureSlots } from '../modules/bookings/cancel-future-slots'
import { AppError } from '../shared/errors/AppError'
import { buildApp } from '../__tests__/helpers/build-app'
import { slotsRoute } from '../modules/packages/routes/slots.route'

process.env.CPF_SECRET = 'segredo-de-teste'

// Segunda trava (a primeira está no vitest.integration.config.ts): nada é escrito
// se o DATABASE_URL não for de um banco local terminado em _test
function assertTestDatabase() {
  const { hostname, pathname } = new URL(process.env.DATABASE_URL ?? 'invalid://')
  if (!['127.0.0.1', 'localhost'].includes(hostname) || !pathname.endsWith('_test')) {
    throw new Error(`Recusado: DATABASE_URL não é o banco de teste (${hostname}${pathname})`)
  }
}

const daysFromNow = (d: number) => new Date(Date.now() + d * 86_400_000)

async function seedPackage(): Promise<{ tenantId: string; packageId: string }> {
  assertTestDatabase()
  const suffix = randomBytes(4).toString('hex')
  const tenant = await prisma.tenant.create({
    data: { name: 'Agência Teste', slug: `agencia-teste-${suffix}`, approvalStatus: 'APPROVED' },
  })
  const pkg = await prisma.tourPackage.create({
    data: {
      tenantId: tenant.id,
      name: 'Trilha Teste',
      description: 'Roteiro de teste',
      duration: 4,
      price: 300,
      capacity: 8,
      difficulty: 'EASY',
      active: true,
      publishedAt: new Date(),
    },
  })
  return { tenantId: tenant.id, packageId: pkg.id }
}

async function seedSlot(
  packageId: string,
  over: Partial<{ startsAt: Date; status: string; booked: number }> = {},
): Promise<{ id: string }> {
  assertTestDatabase()
  return prisma.departureSlot.create({
    data: {
      packageId,
      startsAt: over.startsAt ?? daysFromNow(5),
      capacity: 8,
      status: (over.status ?? 'OPEN') as 'OPEN' | 'FULL' | 'CANCELLED' | 'COMPLETED',
      booked: over.booked ?? 0,
    },
    select: { id: true },
  })
}

// Reserva gravada direto no banco. Horário OPEN passa a FULL com `booked: pax`;
// horário em qualquer outro status fica como está.
async function seedBooking(
  slotId: string,
  over: Partial<{
    status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED'
    paymentId: string | null
    pax: number
  }> = {},
): Promise<{ id: string }> {
  assertTestDatabase()
  const pax = over.pax ?? 2
  const slot = await prisma.departureSlot.findUniqueOrThrow({
    where: { id: slotId },
    select: { status: true, package: { select: { tenantId: true } } },
  })
  const booking = await prisma.booking.create({
    data: {
      tenantId: slot.package.tenantId,
      slotId,
      cancelToken: randomBytes(32).toString('hex'),
      customerName: 'Ana',
      customerEmail: 'ana@x.com',
      customerPhone: '11999999999',
      pax,
      amount: 300,
      status: over.status ?? 'PENDING',
      paymentId: over.paymentId ?? null,
    },
    select: { id: true },
  })
  if (slot.status === 'OPEN') {
    await prisma.departureSlot.update({
      where: { id: slotId },
      data: { status: 'FULL', booked: pax },
    })
  }
  return booking
}

const bookingInput = (over: { tenantId: string; slotId: string }): CreateBookingInput => ({
  tenantSlug: 'agencia-teste',
  customerName: 'Bruno',
  customerEmail: 'bruno@x.com',
  customerPhone: '11988888888',
  cpf: '52998224725',
  pax: 2,
  isPrivate: false,
  expiryMinutes: 30,
  idempotencyKey: null,
  userId: null,
  ...over,
})

const log = { warn: vi.fn(), error: vi.fn() }

beforeEach(async () => {
  assertTestDatabase()
  await prisma.booking.deleteMany()
  await prisma.departureSlot.deleteMany()
  await prisma.tourPackage.deleteMany()
  await prisma.tenant.deleteMany()
  ;(createPixPayment as Mock).mockResolvedValue({
    paymentId: 'mp-pix-fake',
    paymentUrl: 'https://pix.example/fake',
    qrCode: 'pix-fake',
    expiresAt: new Date(Date.now() + 30 * 60_000),
  })
})

afterAll(() => prisma.$disconnect())

it('fumaça: semeia e lê um horário no banco de teste', async () => {
  const { packageId } = await seedPackage()
  const slot = await seedSlot(packageId)
  expect(await prisma.departureSlot.count({ where: { id: slot.id } })).toBe(1)
})

describe('cancelFutureSlots (banco real)', () => {
  it('reserva criada durante o cancelamento em massa nunca fica ativa', async () => {
    const { tenantId, packageId } = await seedPackage()
    const s1 = await seedSlot(packageId)
    const s2 = await seedSlot(packageId, { startsAt: daysFromNow(10) })
    await seedBooking(s1.id, { status: 'CONFIRMED', paymentId: 'mp-1' })

    // Enquanto a reserva de s1 é estornada, um turista tenta reservar s2
    let late: unknown
    ;(refundPayment as Mock).mockImplementationOnce(async () => {
      late = await createBooking(bookingInput({ tenantId, slotId: s2.id })).catch((e) => e)
    })

    await cancelFutureSlots({ packageId }, log)

    expect(late).toBeInstanceOf(AppError)
    expect((late as AppError).message).toBe('Slot indisponível')
    expect(
      await prisma.booking.count({
        where: { slot: { packageId }, status: { in: ['PENDING', 'CONFIRMED'] } },
      }),
    ).toBe(0)
  })

  it('estorno falhando: cancela as demais e devolve erro; repetir conclui', async () => {
    const { packageId } = await seedPackage()
    const s1 = await seedSlot(packageId)
    const s2 = await seedSlot(packageId, { startsAt: daysFromNow(10) })
    const b1 = await seedBooking(s1.id, { status: 'CONFIRMED', paymentId: 'mp-1' })
    const b2 = await seedBooking(s2.id, { status: 'CONFIRMED', paymentId: 'mp-2' })
    ;(refundPayment as Mock).mockRejectedValueOnce(new Error('HTTP 500'))

    await expect(cancelFutureSlots({ packageId }, log)).rejects.toMatchObject({ statusCode: 502 })

    const after = await prisma.booking.findMany({ where: { id: { in: [b1.id, b2.id] } } })
    expect(after.filter((b) => b.status === 'CANCELLED')).toHaveLength(1)
    expect(await prisma.departureSlot.count({ where: { packageId, status: 'CANCELLED' } })).toBe(2)

    ;(refundPayment as Mock).mockResolvedValue(undefined)
    await expect(cancelFutureSlots({ packageId }, log)).resolves.toMatchObject({
      bookingsCancelled: 1,
    })
    expect(
      await prisma.booking.count({ where: { id: { in: [b1.id, b2.id] }, status: 'CANCELLED' } }),
    ).toBe(2)
  })
})

describe('DELETE slot (banco real)', () => {
  const app = buildApp(slotsRoute)

  beforeAll(() => app.ready())
  afterAll(() => app.close())

  async function del(tenantId: string, packageId: string, slotId: string) {
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })
    const token = app.jwt.sign({
      sub: 'admin-1',
      role: 'ADMIN',
      tenantId,
      name: 'Teste',
      approvalStatus: 'APPROVED',
    })
    return app.inject({
      method: 'DELETE',
      url: `/tenants/${tenant.slug}/packages/${packageId}/slots/${slotId}`,
      headers: { authorization: `Bearer ${token}` },
    })
  }

  it('horário cancelado com reserva paga ativa: estorno falha, repetir conclui', async () => {
    const { tenantId, packageId } = await seedPackage()
    const s1 = await seedSlot(packageId, { status: 'CANCELLED', booked: 2 })
    const paid = await seedBooking(s1.id, { status: 'CONFIRMED', paymentId: 'mp-1', pax: 2 })
    ;(refundPayment as Mock).mockRejectedValueOnce(new Error('HTTP 500'))

    const first = await del(tenantId, packageId, s1.id)
    expect(first.statusCode).toBe(502)
    expect(await prisma.booking.count({ where: { id: paid.id, status: 'CONFIRMED' } })).toBe(1)

    const second = await del(tenantId, packageId, s1.id)
    expect(second.statusCode).toBe(200)
    expect(second.json()).toEqual({ message: 'Slot cancelado', bookingsCancelled: 1 })
    expect(await prisma.booking.count({ where: { id: paid.id, status: 'CANCELLED' } })).toBe(1)
    const slot = await prisma.departureSlot.findUniqueOrThrow({ where: { id: s1.id } })
    expect(slot).toMatchObject({ status: 'CANCELLED', booked: 0 })
  })
})
